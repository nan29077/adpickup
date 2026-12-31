import { readFile, stat } from "fs/promises";
import path from "path";
import type { Cafe24Settings, Product } from "./schema";
import { dataUri, download } from "./ai/http";
import { CAFE24_DEFAULT_API_VERSION } from "./cafe24-version";
import { decryptSensitive } from "./crypto";
import { isInternalPath } from "./url";

// ===========================================================================
// 카페24 Open API 연동 어댑터 (mock / real)
// ---------------------------------------------------------------------------
// - 설정(enabled=true + mall_id + access_token)이 갖춰지면 실제 카페24 Admin API 호출
// - 아니면 미리보기(mock) 모드로 동작하여 가짜 상품번호를 반환
// - 액세스 토큰은 2시간, 리프레시 토큰은 2주 동안 유효하다. 갱신하면 리프레시 토큰도 새로 발급되므로
//   반드시 onTokens 로 저장해야 한다 (저장은 cafe24-sync.ts 가 맡는다).
// ===========================================================================

export type Cafe24Mode = "real" | "mock";

export interface Cafe24Result {
  ok: boolean;
  mode: Cafe24Mode;
  cafe24_product_no: string | null;
  error: string | null;
  /** 상품은 연동됐지만 이미지·재고 일부가 반영되지 않은 사유 */
  warning?: string | null;
  sentImages?: { main: string; additional: string[] } | null;
}

export interface Cafe24Tokens {
  access_token: string;
  refresh_token: string;
}

const MALL_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const TIMEOUT_MS = 30_000;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_ADDITIONAL_IMAGES = 20;
const MAX_ADDITIONAL_TOTAL = 20 * 1024 * 1024; // 카페24 한 번 호출 한도(30MB)는 Base64 로 커진 크기 기준
/** 원산지 "기타" 번호 — 원산지명을 직접 입력할 때 사용 */
const ORIGIN_ETC = 1800;

/** 실제 연동 가능 여부 (키/토큰이 모두 있고 enabled=true) */
export function isCafe24Configured(s: Cafe24Settings | undefined | null): boolean {
  if (!s) return false;
  return Boolean(s.enabled && s.mall_id?.trim() && s.access_token?.trim());
}

/** 토큰 자동 갱신에 필요한 값이 모두 있는지 */
export function canRefreshCafe24Token(s: Cafe24Settings | undefined | null): boolean {
  return Boolean(s && MALL_ID.test(s.mall_id ?? "") && s.client_id?.trim() && s.client_secret?.trim() && s.refresh_token?.trim());
}

/** 설정 상태를 사람이 읽을 수 있는 요약으로 반환 */
export function cafe24StatusSummary(s: Cafe24Settings | undefined | null): {
  configured: boolean;
  reason: string;
} {
  if (!s) return { configured: false, reason: "설정 없음 (미리보기 모드)" };
  if (!s.enabled) return { configured: false, reason: "연동 비활성화 (미리보기 모드)" };
  if (!s.mall_id?.trim()) return { configured: false, reason: "몰 아이디 미입력" };
  if (!s.access_token?.trim()) return { configured: false, reason: "Access Token 미입력" };
  return { configured: true, reason: "실제 연동 활성화" };
}

/** CAFE24_API_URL: 로컬 시험용 가짜 서버 주소. 운영에서는 항상 카페24 주소만 사용한다 */
function apiBase(mallId: string): string {
  if (process.env.NODE_ENV !== "production" && process.env.CAFE24_API_URL) return process.env.CAFE24_API_URL;
  return `https://${mallId}.cafe24api.com`;
}

class Cafe24Error extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** 리프레시 토큰으로 새 토큰을 발급받는다. 이전 리프레시 토큰은 즉시 폐기된다 */
export async function requestCafe24Tokens(s: Cafe24Settings): Promise<Cafe24Tokens> {
  if (!canRefreshCafe24Token(s)) throw new Error("토큰 자동 갱신에 필요한 Client ID, Client Secret, Refresh Token을 입력하세요.");
  const basic = Buffer.from(`${s.client_id.trim()}:${decryptSensitive(s.client_secret)}`).toString("base64");
  const res = await fetch(`${apiBase(s.mall_id)}/api/v2/oauth/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: decryptSensitive(s.refresh_token) }),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error_description?: string };
  if (!res.ok || !data.access_token || !data.refresh_token) {
    throw new Cafe24Error(`카페24 토큰 갱신에 실패했습니다. ${data.error_description ?? `HTTP ${res.status}`} 카페24에서 토큰을 다시 발급해 입력하세요.`, res.status);
  }
  return { access_token: data.access_token, refresh_token: data.refresh_token };
}

type Api = <T>(method: string, path: string, body?: unknown) => Promise<T>;

/** 401 이면 토큰을 한 번만 갱신하고 다시 보내는 호출 함수 */
function createApi(s: Cafe24Settings, renewToken: (staleToken: string) => Promise<string>): Api {
  let token = decryptSensitive(s.access_token);
  const send = (method: string, path: string, body?: unknown) =>
    fetch(`${apiBase(s.mall_id)}/api/v2/admin${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "X-Cafe24-Api-Version": s.api_version || CAFE24_DEFAULT_API_VERSION,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  return async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    let res = await send(method, path, body);
    if (res.status === 401 && canRefreshCafe24Token(s)) {
      token = await renewToken(token);
      res = await send(method, path, body);
    }
    const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    if (!res.ok) throw new Cafe24Error(data.error?.message || `카페24 API 오류 (HTTP ${res.status})`, res.status);
    return data as T;
  };
}

/** Product → 카페24 상품 요청 필드. 옵션은 등록할 때만 보낸다(등록 후에는 카페24에서 품목 단위로 관리) */
function toCafe24Fields(p: Product, creating: boolean): Record<string, unknown> {
  const fields: Record<string, unknown> = {
    product_name: p.name.slice(0, 250),
    custom_product_code: p.product_code,
    price: String(p.price),
    retail_price: String(p.retail_price),
    supply_price: String(p.supply_price),
    display: p.display_status === "displayed" ? "T" : "F",
    selling: p.sell_status === "selling" ? "T" : "F",
    description: p.description,
    summary_description: p.summary.slice(0, 255),
    model_name: p.model_name ?? undefined,
  };
  // 브랜드·제조사는 카페24에 먼저 등록한 8자리 코드만 받으므로 이름을 보내지 않는다
  if (p.origin) {
    fields.origin_classification = "E";
    fields.origin_place_no = ORIGIN_ETC;
    fields.origin_place_value = p.origin.slice(0, 30);
  }
  if (creating) {
    fields.product_condition = "N";
    if (p.options.length > 0) {
      fields.has_option = "T";
      fields.options = p.options.map((o) => ({ name: o.name, value: o.values }));
    }
  }
  return fields;
}

function imageMime(b: Buffer): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return "image/png";
  if (b.subarray(0, 4).toString("latin1") === "GIF8") return "image/gif";
  return null;
}

/** 사이트에 포함된 이미지("/images/...")는 외부로 요청하지 않고 public 폴더에서 바로 읽는다 */
async function readSiteImage(url: string): Promise<Buffer> {
  const root = path.join(process.cwd(), "public", "images");
  const missing = new Error("사이트 이미지 파일을 찾을 수 없습니다. /images/ 로 시작하는 주소나 https 주소를 입력해 주세요.");
  let file: string;
  try {
    file = path.join(/* turbopackIgnore: true */ process.cwd(), "public", decodeURIComponent(url.split(/[?#]/)[0]));
  } catch {
    throw missing;
  }
  if (!file.startsWith(root + path.sep)) throw missing;
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) throw missing;
  if (info.size > MAX_IMAGE_BYTES) throw new Error("이미지 크기가 5MB를 넘습니다.");
  return readFile(file);
}

async function loadImage(url: string): Promise<{ uri: string; size: number }> {
  const file = isInternalPath(url) ? await readSiteImage(url) : await download(url, {}, { maxBytes: MAX_IMAGE_BYTES, timeout: TIMEOUT_MS });
  const mime = imageMime(file);
  if (!mime) throw new Error("카페24는 JPG, PNG, GIF 이미지만 받습니다.");
  return { uri: dataUri(file, mime), size: file.length };
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : "알 수 없는 오류");

/** 바뀐 이미지만 보낸다. 실패한 부분은 warnings 에 남기고 다음 연동 때 다시 시도한다 */
async function syncImages(api: Api, shopNo: number, no: string, p: Product, warnings: string[]) {
  const sent = { main: p.cafe24_sent_images?.main ?? "", additional: p.cafe24_sent_images?.additional ?? [] };
  if (p.main_image_url && p.main_image_url !== sent.main) {
    try {
      const { uri } = await loadImage(p.main_image_url);
      await api("POST", `/products/${no}/images`, { shop_no: shopNo, request: { image_upload_type: "A", detail_image: uri } });
      sent.main = p.main_image_url;
    } catch (e) {
      warnings.push(`대표 이미지를 보내지 못했습니다: ${messageOf(e)}`);
    }
  }
  const wanted = p.additional_image_urls.slice(0, MAX_ADDITIONAL_IMAGES);
  if (wanted.join("\n") !== sent.additional.join("\n")) {
    try {
      const path = `/products/${no}/additionalimages`;
      if (wanted.length === 0) {
        await api("DELETE", path);
      } else {
        const images: string[] = [];
        let total = 0;
        for (const url of wanted) {
          const { uri, size } = await loadImage(url);
          total += size;
          if (total > MAX_ADDITIONAL_TOTAL) throw new Error("추가 이미지 전체 크기가 20MB를 넘습니다.");
          images.push(uri);
        }
        await api(sent.additional.length > 0 ? "PUT" : "POST", path, { shop_no: shopNo, request: { additional_image: images } });
      }
      sent.additional = wanted;
    } catch (e) {
      warnings.push(`추가 이미지를 보내지 못했습니다: ${messageOf(e)}`);
    }
  }
  return sent;
}

/** 재고는 품목 단위라 품목이 1개일 때만 보낼 수 있다 */
async function syncStock(api: Api, shopNo: number, no: string, p: Product, warnings: string[]) {
  try {
    const { variants } = await api<{ variants?: Array<{ variant_code: string }> }>("GET", `/products/${no}/variants?shop_no=${shopNo}`);
    if (variants?.length !== 1) {
      warnings.push(variants?.length ? "옵션 상품은 옵션별 재고를 카페24 관리자에서 입력해 주세요." : "카페24 품목을 찾지 못해 재고를 보내지 못했습니다.");
      return;
    }
    await api("PUT", `/products/${no}/variants/${variants[0].variant_code}/inventories`, {
      shop_no: shopNo,
      request: { use_inventory: "T", quantity: p.stock, display_soldout: "T" },
    });
  } catch (e) {
    warnings.push(`재고를 보내지 못했습니다: ${messageOf(e)}`);
  }
}

async function createProduct(api: Api, shopNo: number, p: Product): Promise<string> {
  // 이전 시도의 응답이 끊겨 상품번호를 저장하지 못했을 수 있으므로 같은 자체 상품코드를 먼저 찾는다
  const found = await api<{ products?: Array<{ product_no: number | string; product_name: string }> }>(
    "GET", `/products?${new URLSearchParams({ shop_no: String(shopNo), custom_product_code: p.product_code, limit: "1" })}`
  );
  const same = found.products?.[0];
  if (same) {
    if (same.product_name !== p.name) throw new Error(`카페24에 같은 상품코드를 쓰는 다른 상품이 있습니다(상품번호 ${same.product_no}). 상품코드를 바꿔 주세요.`);
    return String(same.product_no);
  }
  const created = await api<{ product?: { product_no?: number | string } }>("POST", "/products", { shop_no: shopNo, request: toCafe24Fields(p, true) });
  if (created.product?.product_no == null) throw new Error("카페24 응답에 상품번호가 없습니다. 카페24 관리자에서 등록 여부를 확인해 주세요.");
  return String(created.product.product_no);
}

/**
 * 상품을 카페24에 등록하거나(처음), 이미 연동된 상품이면 수정한다. 실제 키가 없으면 mock 으로 동작.
 * @param sendStock 이미 연동된 상품의 재고도 덮어쓸지 (새로 등록하면 항상 보낸다)
 * @param renewToken 만료된 토큰을 받아 새 액세스 토큰(평문)을 돌려준다. 새 토큰 저장까지 책임진다
 */
export async function cafe24SyncProduct(
  settings: Cafe24Settings | undefined | null,
  product: Product,
  renewToken: (staleToken: string) => Promise<string>,
  sendStock = false
): Promise<Cafe24Result> {
  // ── 미리보기(mock) 모드 ──────────────────────────────────────────────
  if (!isCafe24Configured(settings)) {
    // 실제로 연동한 상품번호는 미리보기로 덮어쓰지 않는다
    if (product.cafe24_mode === "real" && product.cafe24_product_no) {
      return { ok: false, mode: "real", cafe24_product_no: product.cafe24_product_no, error: "카페24 실제 연동이 꺼져 있어 변경 내용을 보내지 못했습니다." };
    }
    return { ok: true, mode: "mock", cafe24_product_no: product.cafe24_product_no ?? `MOCK-${Date.now().toString().slice(-8)}`, error: null };
  }

  // ── 실제 연동 모드 ───────────────────────────────────────────────────
  const s = settings as Cafe24Settings;
  if (!MALL_ID.test(s.mall_id ?? "")) {
    return { ok: false, mode: "real", cafe24_product_no: null, error: "카페24 쇼핑몰 ID 형식이 올바르지 않습니다." };
  }
  const shopNo = s.shop_no || 1;
  const api = createApi(s, renewToken);
  let no = product.cafe24_mode === "real" ? product.cafe24_product_no : null;
  let current = product;
  try {
    if (no) {
      try {
        await api("PUT", `/products/${no}`, { shop_no: shopNo, request: toCafe24Fields(product, false) });
      } catch (e) {
        // 카페24에서 삭제된 상품이면 새로 등록한다
        if (!(e instanceof Cafe24Error) || e.status !== 404) throw e;
        no = null;
      }
    }
    if (!no) {
      current = { ...product, cafe24_sent_images: null };
      no = await createProduct(api, shopNo, current);
      sendStock = true;
    }
  } catch (e) {
    return { ok: false, mode: "real", cafe24_product_no: no, error: messageOf(e) };
  }
  const warnings: string[] = [];
  const sentImages = await syncImages(api, shopNo, no, current, warnings);
  if (sendStock) await syncStock(api, shopNo, no, current, warnings);
  return { ok: true, mode: "real", cafe24_product_no: no, error: null, warning: warnings.join(" ") || null, sentImages };
}
