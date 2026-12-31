"use server";

import { encryptSensitive } from "../crypto";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { tx, getDb } from "../db";
import { requireRole } from "../auth";
import { genId } from "../crypto";
import { addWalletTxOnce, audit, notifyUser } from "../services";
import { syncProduct } from "../cafe24-sync";
import { CAFE24_DEFAULT_API_VERSION, isCafe24ApiVersion } from "../cafe24-version";
import { isSellable } from "../commerce";
import type {
  Product,
  ProductCategory,
  CreatorYoutubeChannel,
  CreatorShortsLink,
  Database,
} from "../schema";
import type { ActionState } from "@/components/form";
import { formatDate } from "../date";
import { displayName } from "../schema";
import { channelKey, isPostOnPlatform, postKey } from "../post-url";
import { isHttpUrl, isInternalPath } from "../url";
import { proOnlyError } from "../membership";

/**
 * 비밀값 입력칸 처리: 새 값을 입력하면 암호화해 교체, 비워 두면 기존 값을 유지(평문이면 이번에 암호화),
 * "clear_<이름>" 체크 시 삭제. 비밀값은 화면(HTML)으로 다시 내려보내지 않는다.
 */
function keepOrReplaceSecret(fd: FormData, name: string, previous: string | undefined): string {
  if (fd.get(`clear_${name}`) === "on") return "";
  const next = String(fd.get(name) || "").trim();
  if (next) return encryptSensitive(next);
  return previous ? encryptSensitive(previous) : "";
}

const now = () => new Date().toISOString();

// ===========================================================================
// 최고관리자 — 상품 카테고리 관리
// ===========================================================================
export async function addProductCategoryAction(fd: FormData): Promise<void> {
  await requireRole("admin");
  const name = String(fd.get("name") || "").trim().slice(0, 30);
  const parentId = String(fd.get("parent_id") || "").trim() || null;
  if (!name) return;
  tx((db) => {
    if (parentId && !db.product_categories.some((c) => c.id === parentId)) return;
    // 같은 분류 안에 같은 이름이 있으면 새로 만들지 않고 다시 켠다
    const existing = db.product_categories.find((c) => c.parent_id === parentId && c.name === name);
    if (existing) { existing.is_active = true; return; }
    const siblings = db.product_categories.filter((c) => c.parent_id === parentId);
    const level = parentId
      ? ((db.product_categories.find((c) => c.id === parentId)?.level ?? 1) + 1)
      : 1;
    const cat: ProductCategory = {
      id: genId(),
      name,
      parent_id: parentId,
      level: Math.min(3, level) as 1 | 2 | 3,
      sort_order: siblings.length,
      is_active: true,
    };
    db.product_categories.push(cat);
  });
  revalidatePath("/admin/products/categories");
  revalidatePath("/admin/products/new");
}

export async function toggleProductCategoryAction(fd: FormData): Promise<void> {
  await requireRole("admin");
  const id = String(fd.get("id") || "");
  tx((db) => {
    const cat = db.product_categories.find((c) => c.id === id);
    if (cat) cat.is_active = !cat.is_active;
  });
  revalidatePath("/admin/products/categories");
}

// ===========================================================================
// 최고관리자 — 카페24 연동 설정
// ===========================================================================
export async function saveCafe24SettingsAction(
  _prev: ActionState,
  fd: FormData
): Promise<ActionState> {
  const admin = await requireRole("admin");
  // 쇼핑몰 ID 는 카페24 형식(영문 소문자·숫자·하이픈)만 — 다른 주소로 액세스 토큰이 전송되는 것 방지
  const mallId = String(fd.get("mall_id") || "").trim().toLowerCase();
  if (mallId && !/^[a-z0-9][a-z0-9-]{0,63}$/.test(mallId)) {
    return { ok: false, message: "쇼핑몰 ID는 영문 소문자·숫자·하이픈만 입력하세요. (예: myshop)" };
  }
  const apiVersion = String(fd.get("api_version") || "").trim() || CAFE24_DEFAULT_API_VERSION;
  if (!isCafe24ApiVersion(apiVersion)) {
    return { ok: false, message: `API 버전은 날짜 형식으로 입력하세요. (예: ${CAFE24_DEFAULT_API_VERSION})` };
  }
  tx((db) => {
    const prev = db.settings.cafe24;
    const tokensChanged = ["client_secret", "access_token", "refresh_token"].some((k) => !!String(fd.get(k) || "").trim() || fd.get(`clear_${k}`) === "on");
    db.settings.cafe24 = {
      enabled: fd.get("enabled") === "on",
      mall_id: mallId,
      client_id: String(fd.get("client_id") || "").trim(),
      // 비밀값: 새로 입력한 경우에만 교체, 비워 두면 기존 값 유지 (모두 암호화 저장)
      client_secret: keepOrReplaceSecret(fd, "client_secret", prev?.client_secret),
      access_token: keepOrReplaceSecret(fd, "access_token", prev?.access_token),
      refresh_token: keepOrReplaceSecret(fd, "refresh_token", prev?.refresh_token),
      api_version: apiVersion,
      shop_no: Math.max(1, Math.floor(Number(fd.get("shop_no"))) || 1),
      // 토큰을 새로 입력하거나 지우면 갱신 기록도 초기화한다
      token_refreshed_at: tokensChanged ? null : prev?.token_refreshed_at ?? null,
      token_error: tokensChanged ? null : prev?.token_error ?? null,
    };
    const rateInput = String(fd.get("default_commission_rate") ?? "").trim();
    const rate = Math.max(0, Math.min(90, Math.floor(Number(rateInput || 10)) || 0));
    db.settings.shorts_commerce_default_commission_rate = rate;
    db.settings.updated_at = now();
    db.settings.updated_by = admin.id;
  });
  revalidatePath("/admin/products/cafe24");
  return { ok: true, message: "카페24 연동 설정이 저장되었습니다." };
}

// ===========================================================================
// 최고관리자 — 상품 등록 (카페24 표준 폼)
// ===========================================================================
const text = (max: number) => z.string().trim().max(max, `${max.toLocaleString("ko-KR")}자 이내로 입력하세요.`).default("");
const wholeNumber = (max = 1_000_000_000) =>
  z.coerce.number({ message: "숫자로 입력하세요." }).int("소수점 없이 입력하세요.").min(0, "0 이상으로 입력하세요.").max(max, `${max.toLocaleString("ko-KR")} 이하로 입력하세요.`);
const splitList = (value: string) => [...new Set(value.split(/[\n,]/).map((v) => v.trim()).filter(Boolean))];
const imageUrl = (value: string) => isHttpUrl(value) || isInternalPath(value);

const productSchema = z.object({
  name: z.string().trim().min(1, "상품명을 입력하세요.").max(250, "250자 이내로 입력하세요."),
  product_code: text(40),
  category_id: text(64),
  retail_price: wholeNumber(),
  price: wholeNumber(),
  supply_price: wholeNumber(),
  stock: wholeNumber(1_000_000),
  summary: text(255),
  description: text(100_000),
  main_image_url: text(2000).refine((v) => !v || imageUrl(v), "https://로 시작하는 이미지 주소를 입력하세요."),
  additional_image_urls: text(50_000).transform(splitList)
    .refine((urls) => urls.every(imageUrl), "https://로 시작하는 이미지 주소만 입력하세요.")
    .refine((urls) => urls.length <= 20, "추가 이미지는 20개까지 등록할 수 있습니다."),
  shipping_fee_type: z.enum(["free", "fixed", "conditional"]).default("conditional"),
  shipping_fee: wholeNumber(),
  shipping_info: text(500),
  brand: text(100),
  manufacturer: text(100),
  origin: text(100),
  model_name: text(100),
  keywords: text(1000).transform(splitList),
  option_name: text(50),
  option_values: text(1000).transform(splitList),
  commission_rate: wholeNumber(90),
  display_status: z.enum(["displayed", "hidden"]).default("displayed"),
  sell_status: z.enum(["selling", "stopped", "soldout"]).default("selling"),
});

type ProductInput = Pick<Product,
  | "name" | "category_id" | "retail_price" | "price" | "supply_price" | "stock" | "options" | "summary" | "description"
  | "main_image_url" | "additional_image_urls" | "shipping_fee_type" | "shipping_fee" | "shipping_info" | "brand" | "manufacturer"
  | "origin" | "model_name" | "keywords" | "display_status" | "sell_status" | "commission_rate">;

/** 상품 등록·수정 폼 공통 검증 */
function readProductForm(fd: FormData): { error: ActionState } | { code: string; input: ProductInput } {
  const raw: Record<string, string> = {};
  for (const key of Object.keys(productSchema.shape)) {
    const value = fd.get(key);
    if (typeof value === "string") raw[key] = value;
  }
  const settings = getDb().settings;
  for (const key of ["retail_price", "supply_price", "stock", "shipping_fee"]) raw[key] ||= "0";
  raw.commission_rate ||= String(settings.shorts_commerce_default_commission_rate ?? 10);
  const parsed = productSchema.safeParse(raw);
  const fieldErrors: Record<string, string> = {};
  if (!raw.price) fieldErrors.price = "판매가를 입력하세요.";
  if (!parsed.success) for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
  if (!parsed.success || Object.keys(fieldErrors).length > 0) {
    return { error: { ok: false, message: "입력값을 확인하세요.", fieldErrors } };
  }
  const { product_code, category_id, option_name, option_values, ...d } = parsed.data;
  if (Boolean(option_name) !== option_values.length > 0) {
    return { error: { ok: false, message: "옵션명과 옵션값을 함께 입력하세요.", fieldErrors: { option_name: "옵션명과 옵션값을 모두 입력하거나 모두 비워 주세요." } } };
  }
  return {
    code: product_code,
    input: {
      ...d,
      category_id: category_id || null,
      options: option_name ? [{ name: option_name, values: option_values }] : [],
      brand: d.brand || null,
      manufacturer: d.manufacturer || null,
      origin: d.origin || null,
      model_name: d.model_name || null,
    },
  };
}

const duplicateCode: ActionState = { ok: false, message: "입력값을 확인하세요.", fieldErrors: { product_code: "다른 상품이 쓰고 있는 상품코드입니다." } };

export async function createProductAction(
  _prev: ActionState,
  fd: FormData
): Promise<ActionState> {
  const admin = await requireRole("admin");
  const form = readProductForm(fd);
  if ("error" in form) return form.error;
  const id = genId();
  const code = form.code || `SC-${Date.now().toString().slice(-8)}`;
  const created = tx((db) => {
    if (db.products.some((p) => p.product_code === code)) return false;
    db.products.push({
      id,
      product_code: code,
      ...form.input,
      cafe24_product_no: null,
      cafe24_sync_status: "not_synced",
      cafe24_synced_at: null,
      cafe24_sync_error: null,
      cafe24_mode: null,
      created_at: now(),
      updated_at: now(),
      created_by: admin.id,
    });
    audit(db, { actorId: admin.id, action: "create_product", targetTable: "products", targetId: id });
    return true;
  });
  if (!created) return duplicateCode;

  // 등록 즉시 카페24 동기화 (옵션 체크 시)
  if (fd.get("sync_cafe24") === "on") await syncProduct(id, admin.id);

  revalidatePath("/admin/products");
  redirect("/admin/products");
}

export async function updateProductAction(
  _prev: ActionState,
  fd: FormData
): Promise<ActionState> {
  const admin = await requireRole("admin");
  const id = String(fd.get("product_id") || "");
  const form = readProductForm(fd);
  if ("error" in form) return form.error;
  const error = tx<ActionState | null>((db) => {
    const p = db.products.find((x) => x.id === id);
    if (!p) return { ok: false, message: "상품을 찾을 수 없습니다. 이미 삭제됐는지 확인하세요." };
    const code = form.code || p.product_code;
    if (db.products.some((x) => x.id !== id && x.product_code === code)) return duplicateCode;
    // 폼을 열어 둔 사이 주문으로 재고가 줄었으면 예전 값으로 되돌리지 않는다
    const stockAtOpen = Number(fd.get("stock_at_open"));
    if (p.stock !== stockAtOpen && form.input.stock === stockAtOpen) form.input.stock = p.stock;
    // 폼은 첫 번째 옵션만 다루므로 나머지 옵션은 그대로 둔다
    form.input.options = [...form.input.options, ...p.options.slice(1)];
    const before = { price: p.price, stock: p.stock, commission_rate: p.commission_rate };
    Object.assign(p, form.input, { product_code: code, updated_at: now() });
    audit(db, {
      actorId: admin.id, action: "update_product", targetTable: "products", targetId: id,
      before, after: { price: p.price, stock: p.stock, commission_rate: p.commission_rate },
    });
    return null;
  });
  if (error) return error;
  if (fd.get("sync_cafe24") === "on") await syncProduct(id, admin.id, { sendStock: fd.get("sync_stock") === "on" });
  revalidatePath("/admin/products");
  redirect("/admin/products");
}

export async function syncProductToCafe24Action(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = String(fd.get("product_id") || "");
  if (id) await syncProduct(id, admin.id);
  revalidatePath("/admin/products");
}

export async function toggleProductDisplayAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = String(fd.get("product_id") || "");
  const linked = tx((db) => {
    const p = db.products.find((x) => x.id === id);
    if (!p) return false;
    p.display_status = p.display_status === "displayed" ? "hidden" : "displayed";
    p.updated_at = now();
    return p.cafe24_mode === "real" && !!p.cafe24_product_no;
  });
  // 앱에서 숨긴 상품이 카페24에서 계속 보이지 않도록 함께 반영한다
  if (linked) await syncProduct(id, admin.id);
  revalidatePath("/admin/products");
}

export async function deleteProductAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = String(fd.get("product_id") || "");
  tx((db) => {
    db.products = db.products.filter((p) => p.id !== id);
    // 연동된 쇼츠에서도 제거
    for (const s of db.creator_shorts_links) {
      if (!s.linked_product_ids.includes(id)) continue;
      s.linked_product_ids = s.linked_product_ids.filter((pid) => pid !== id);
      if (s.linked_product_ids.length === 0) s.status = "draft";
      s.updated_at = now();
    }
    audit(db, { actorId: admin.id, action: "delete_product", targetTable: "products", targetId: id });
  });
  revalidatePath("/admin/products");
}

// ===========================================================================
// 크리에이터 — 채널 운영용 유튜브 계정
// ===========================================================================
export async function addYoutubeChannelAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("creator");
  const channelName = String(fd.get("channel_name") || "").trim();
  const channelUrl = String(fd.get("channel_url") || "").trim();
  const handle = String(fd.get("channel_handle") || "").trim() || null;
  const subs = Number(fd.get("subscriber_count") || 0);
  const desc = String(fd.get("description") || "").trim() || null;
  if (!channelName) return { ok: false, message: "채널명을 입력하세요.", fieldErrors: { channel_name: "채널명을 입력하세요." } };
  // http(s) 주소만 허용
  if (!isHttpUrl(channelUrl)) return { ok: false, message: "채널 URL을 확인하세요.", fieldErrors: { channel_url: "https:// 로 시작하는 채널 주소를 입력하세요." } };
  if (!isPostOnPlatform(channelUrl, "youtube")) return { ok: false, message: "채널 URL을 확인하세요.", fieldErrors: { channel_url: "유튜브 채널 주소를 입력하세요." } };
  if (!Number.isSafeInteger(subs) || subs < 0) return { ok: false, message: "구독자 수를 확인하세요.", fieldErrors: { subscriber_count: "0 이상의 숫자로 입력하세요." } };
  const added = tx((db) => {
    const key = channelKey(channelUrl);
    if (db.creator_youtube_channels.some((c) => c.creator_id === user.id && isHttpUrl(c.channel_url) && channelKey(c.channel_url) === key)) return false;
    const ch: CreatorYoutubeChannel = {
      id: genId(),
      creator_id: user.id,
      channel_name: channelName,
      channel_url: channelUrl,
      channel_handle: handle,
      subscriber_count: subs,
      description: desc,
      verified_status: "unverified",
      created_at: now(),
      updated_at: now(),
    };
    db.creator_youtube_channels.push(ch);
    return true;
  });
  if (!added) return { ok: false, message: "이미 등록한 채널입니다.", fieldErrors: { channel_url: "이미 등록한 채널입니다." } };
  revalidatePath("/creator/social");
  revalidatePath("/creator/shorts-commerce");
  return { ok: true, message: "운영 채널을 등록했습니다." };
}

export async function deleteYoutubeChannelAction(fd: FormData): Promise<void> {
  const user = await requireRole("creator");
  const id = String(fd.get("id") || "");
  tx((db) => {
    db.creator_youtube_channels = db.creator_youtube_channels.filter(
      (c) => !(c.id === id && c.creator_id === user.id)
    );
    for (const s of db.creator_shorts_links) {
      if (s.creator_id === user.id && s.channel_id === id) s.channel_id = null;
    }
  });
  revalidatePath("/creator/social");
  revalidatePath("/creator/shorts-commerce");
}

// ===========================================================================
// 크리에이터 — 쇼츠 등록 + 상품 연동
// ===========================================================================
export async function saveShortsLinkAction(
  _prev: ActionState,
  fd: FormData
): Promise<ActionState> {
  const user = await requireRole("creator");
  const editId = String(fd.get("edit_id") || "").trim();
  const shortsUrl = String(fd.get("shorts_url") || "").trim();
  const title = String(fd.get("title") || "").trim();
  const contentNote = String(fd.get("content_note") || "").trim();
  const channelId = String(fd.get("channel_id") || "").trim() || null;
  const productIds = String(fd.get("product_ids") || "")
    .split(",").map((s) => s.trim()).filter(Boolean);

  if (!shortsUrl) return { ok: false, message: "쇼츠 링크를 입력하세요." };
  if (!isHttpUrl(shortsUrl)) return { ok: false, message: "쇼츠 링크는 http(s) 주소여야 합니다." };
  // 주소 어딘가에 youtube 글자가 있는지가 아니라 실제 도메인을 확인한다
  if (!isPostOnPlatform(shortsUrl, "youtube")) {
    return { ok: false, message: "유튜브 쇼츠 링크 형식이 아닙니다." };
  }

  const result = tx<ActionState | null>((db) => {
    const proBlock = proOnlyError(db, user);
    if (proBlock) return { ok: false, message: proBlock };
    // 본인 운영 채널만 연결 가능
    if (channelId && !db.creator_youtube_channels.some((c) => c.id === channelId && c.creator_id === user.id)) {
      return { ok: false, message: "본인 운영 채널만 선택할 수 있습니다." };
    }
    // 판매 중인(진열·판매 가능) 상품만 연동
    const own = db.creator_shorts_links.filter((s) => s.creator_id === user.id);
    const link = own.find((s) => s.id === editId);
    if (editId && !link) return { ok: false, message: "수정할 쇼츠를 찾을 수 없습니다. 새로고침한 뒤 다시 시도해 주세요." };
    if (own.some((s) => s !== link && isHttpUrl(s.shorts_url) && postKey(s.shorts_url) === postKey(shortsUrl))) {
      return { ok: false, message: "이미 등록한 쇼츠입니다. 아래 목록에서 수정해 주세요." };
    }
    // 잠시 품절되거나 판매를 멈춘 상품은 화면에서 고를 수 없으므로, 이미 연동돼 있었다면 그대로 둔다
    const paused = (link?.linked_product_ids ?? []).filter((id) => db.products.some((p) => p.id === id && !isSellable(p)));
    const validIds = [...new Set([...productIds.filter((id) => db.products.some((p) => p.id === id && isSellable(p))), ...paused])];
    const status = validIds.length > 0 ? "linked" : "draft";
    if (link) {
      link.shorts_url = shortsUrl;
      link.title = title;
      link.content_note = contentNote;
      link.channel_id = channelId;
      link.linked_product_ids = validIds;
      link.status = status;
      link.updated_at = now();
    } else {
      const created: CreatorShortsLink = {
        id: genId(),
        creator_id: user.id,
        channel_id: channelId,
        shorts_url: shortsUrl,
        title,
        content_note: contentNote,
        linked_product_ids: validIds,
        status,
        created_at: now(),
        updated_at: now(),
      };
      db.creator_shorts_links.push(created);
    }
    return null;
  });
  if (result) return result;
  revalidatePath("/creator/shorts-commerce");
  return { ok: true, message: "쇼츠가 저장되었습니다." };
}

export async function deleteShortsLinkAction(fd: FormData): Promise<void> {
  const user = await requireRole("creator");
  const id = String(fd.get("id") || "");
  tx((db) => {
    db.creator_shorts_links = db.creator_shorts_links.filter(
      (s) => !(s.id === id && s.creator_id === user.id)
    );
  });
  revalidatePath("/creator/shorts-commerce");
}

// ===========================================================================
// 최고관리자 — 쇼츠 커머스 판매/발주/배송 관리
// ===========================================================================
// 주문 상태 전이 규칙: 결제완료 → 상품준비 → 배송중 → 배송완료 / (배송 전) 취소
const ORDER_TRANSITIONS: Record<string, string[]> = {
  paid: ["preparing", "shipped", "cancelled"],
  preparing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
};

const orderSchema = z.object({
  product_id: z.string().min(1, "상품을 선택하세요."),
  creator_id: z.string().min(1, "판매한 크리에이터를 선택하세요."),
  cafe24_order_no: z.string().trim().max(40, "40자 이내로 입력하세요.").regex(/^[A-Za-z0-9-]*$/, "영문, 숫자, 하이픈만 입력하세요."),
  quantity: wholeNumber(10_000).refine((v) => v >= 1, "1개 이상 입력하세요."),
  unit_price: wholeNumber(),
  buyer_name: z.string().trim().min(1, "받는 사람을 입력하세요.").max(50, "50자 이내로 입력하세요."),
  buyer_phone: z.string().trim().regex(/^[0-9+() -]{8,20}$/, "연락처를 확인하세요."),
  zipcode: z.string().trim().regex(/^\d{5}$/, "우편번호 5자리를 입력하세요."),
  address: z.string().trim().min(5, "주소를 입력하세요.").max(200, "200자 이내로 입력하세요."),
  delivery_memo: text(200),
});

/** 하루 단위로 이어지는 주문번호 (한국 날짜 기준, 예: 20261223-1000001) */
function nextOrderNo(db: Database): string {
  const day = formatDate(new Date()).replaceAll("-", "");
  const last = db.product_orders
    .filter((o) => o.order_no.startsWith(`${day}-`))
    .reduce((max, o) => Math.max(max, Number(o.order_no.slice(9)) || 0), 1_000_000);
  return `${day}-${last + 1}`;
}

// 최고관리자 주문 직접 등록: 카페24 등 외부에서 결제된 주문을 옮겨 적어 발주·배송·수수료 정산으로 잇는다.
export async function createOrderAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireRole("admin");
  const raw = Object.fromEntries(Object.keys(orderSchema.shape).map((k) => [k, String(fd.get(k) ?? "")]));
  const parsed = orderSchema.safeParse(raw);
  const fieldErrors: Record<string, string> = {};
  for (const k of ["quantity", "unit_price"]) if (!raw[k].trim()) fieldErrors[k] = "숫자를 입력하세요.";
  if (!parsed.success) for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
  if (!parsed.success || Object.keys(fieldErrors).length > 0) return { ok: false, message: "입력값을 확인하세요.", fieldErrors };
  const d = parsed.data;
  const invalid = (field: string, message: string): ActionState => ({ ok: false, message: "입력값을 확인하세요.", fieldErrors: { [field]: message } });
  let orderId = "";
  const error = tx<ActionState | null>((db) => {
    const product = db.products.find((p) => p.id === d.product_id);
    if (!product) return invalid("product_id", "상품을 찾을 수 없습니다.");
    const creator = db.profiles.find((p) => p.id === d.creator_id && p.role === "creator" && p.status === "active");
    if (!creator) return invalid("creator_id", "활동 중인 크리에이터를 선택하세요.");
    if (d.cafe24_order_no && db.product_orders.some((o) => o.cafe24_order_no === d.cafe24_order_no && o.product_id === product.id && o.status !== "cancelled")) {
      return invalid("cafe24_order_no", "이미 등록한 주문번호와 상품입니다.");
    }
    if (product.stock < d.quantity) return invalid("quantity", `남은 재고는 ${product.stock.toLocaleString("ko-KR")}개입니다.`);
    product.stock -= d.quantity;
    product.updated_at = now();
    const amount = d.unit_price * d.quantity;
    // 이 상품을 연결한 쇼츠가 하나뿐이면 유입 쇼츠로 기록한다
    const links = db.creator_shorts_links.filter((s) => s.creator_id === creator.id && s.linked_product_ids.includes(product.id));
    orderId = genId();
    db.product_orders.push({
      id: orderId,
      order_no: nextOrderNo(db),
      product_id: product.id,
      product_name: product.name,
      product_image: product.main_image_url,
      creator_id: creator.id,
      creator_name: displayName(creator),
      shorts_link_id: links.length === 1 ? links[0].id : null,
      quantity: d.quantity,
      unit_price: d.unit_price,
      amount,
      commission_rate: product.commission_rate,
      creator_commission: Math.floor((amount * product.commission_rate) / 100),
      buyer_name: d.buyer_name,
      buyer_phone: d.buyer_phone,
      zipcode: d.zipcode,
      address: d.address,
      delivery_memo: d.delivery_memo,
      status: "paid",
      courier: null,
      tracking_no: null,
      cafe24_order_no: d.cafe24_order_no || null,
      stock_deducted: true,
      ordered_at: now(),
      shipped_at: null,
      updated_at: now(),
    });
    notifyUser(db, { recipientId: creator.id, title: "쇼츠 커머스 판매가 등록되었습니다", message: `${product.name} · ${d.quantity}개 · 배송이 완료되면 수수료가 적립됩니다.`, link: "/creator/shorts-commerce" });
    audit(db, { actorId: admin.id, action: "create_order", targetTable: "product_orders", targetId: orderId, after: { product_id: product.id, creator_id: creator.id, quantity: d.quantity, amount } });
    return null;
  });
  if (error) return error;
  revalidatePath("/admin/products/orders");
  redirect(`/admin/products/orders/${orderId}`);
}

/** 배송 완료 시 판매 크리에이터에게 수수료 적립 (주문당 1회) */
function creditCommerceCommission(db: Database, o: { id: string; creator_id: string; creator_commission: number; order_no: string; product_name: string }) {
  if (!o.creator_id || !(o.creator_commission > 0)) return;
  if (!db.profiles.some((p) => p.id === o.creator_id)) return;
  addWalletTxOnce(db, {
    userId: o.creator_id,
    type: "commerce_commission",
    amount: o.creator_commission,
    status: "available",
    relatedTable: "product_orders",
    relatedId: o.id,
    memo: `쇼츠 커머스 판매 수수료: ${o.product_name} (${o.order_no})`,
  });
  notifyUser(db, {
    recipientId: o.creator_id,
    title: "쇼츠 커머스 수수료가 적립되었습니다",
    message: `${o.product_name} · ${o.creator_commission.toLocaleString()}원`,
    link: "/creator/wallet",
  });
}

export async function updateOrderShippingAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = String(fd.get("order_id") || "");
  const courier = String(fd.get("courier") || "").trim();
  const trackingNo = String(fd.get("tracking_no") || "").trim();
  if (!courier || !/^[0-9-]{6,30}$/.test(trackingNo)) return;
  tx((db) => {
    const o = db.product_orders.find((x) => x.id === id);
    if (!o) return;
    // 배송 전(결제완료/상품준비) 또는 배송중(송장 수정)인 주문만 송장 등록 가능
    if (!["paid", "preparing", "shipped"].includes(o.status)) return;
    o.courier = courier;
    o.tracking_no = trackingNo;
    if (o.status !== "shipped") {
      o.status = "shipped";
      o.shipped_at = now();
    }
    o.updated_at = now();
    audit(db, { actorId: admin.id, action: "order_ship", targetTable: "product_orders", targetId: id });
  });
  revalidatePath("/admin/products/orders");
  revalidatePath(`/admin/products/orders/${id}`);
}

export async function setOrderStatusAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = String(fd.get("order_id") || "");
  const status = String(fd.get("status") || "") as
    | "paid" | "preparing" | "shipped" | "delivered" | "cancelled";
  if (!["paid", "preparing", "shipped", "delivered", "cancelled"].includes(status)) return;
  tx((db) => {
    const o = db.product_orders.find((x) => x.id === id);
    if (!o) return;
    if (!(ORDER_TRANSITIONS[o.status] ?? []).includes(status)) return; // 허용되지 않은 상태 변경 차단
    const before = o.status;
    o.status = status;
    // 직접 등록할 때 뺀 재고만 되돌린다 (예전 주문은 재고를 빼지 않았다)
    if (status === "cancelled" && o.stock_deducted) {
      const product = db.products.find((p) => p.id === o.product_id);
      if (product) { product.stock += o.quantity; product.updated_at = now(); }
      o.stock_deducted = false;
    }
    if (status === "cancelled" && db.profiles.some((p) => p.id === o.creator_id)) {
      notifyUser(db, { recipientId: o.creator_id, title: "쇼츠 커머스 주문이 취소되었습니다", message: `${o.product_name} · ${o.quantity}개 · 이 주문의 수수료는 적립되지 않습니다.`, link: "/creator/shorts-commerce" });
    }
    if (status === "shipped" && !o.shipped_at) o.shipped_at = now();
    if (status === "delivered") {
      if (!o.shipped_at) o.shipped_at = now();
      creditCommerceCommission(db, o);
    }
    o.updated_at = now();
    audit(db, { actorId: admin.id, action: `order_status_${status}`, targetTable: "product_orders", targetId: id, before: { status: before } });
  });
  revalidatePath("/admin/products/orders");
  revalidatePath(`/admin/products/orders/${id}`);
}
