"use server";

import { encryptSensitive } from "../crypto";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { tx, getDb } from "../db";
import { requireRole } from "../auth";
import { genId } from "../crypto";
import { addWalletTxOnce, audit, notifyUser } from "../services";
import { cafe24CreateProduct } from "../cafe24";
import { isSellable } from "../commerce";
import type {
  Product,
  ProductOption,
  ProductCategory,
  CreatorYoutubeChannel,
  CreatorShortsLink,
  Database,
} from "../schema";
import type { ActionState } from "@/components/form";
import { isHttpUrl } from "../url";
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
  const name = String(fd.get("name") || "").trim();
  const parentId = String(fd.get("parent_id") || "").trim() || null;
  if (!name) return;
  tx((db) => {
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
  tx((db) => {
    const prev = db.settings.cafe24;
    db.settings.cafe24 = {
      enabled: fd.get("enabled") === "on",
      mall_id: mallId,
      client_id: String(fd.get("client_id") || "").trim(),
      // 비밀값: 새로 입력한 경우에만 교체, 비워 두면 기존 값 유지 (모두 암호화 저장)
      client_secret: keepOrReplaceSecret(fd, "client_secret", prev?.client_secret),
      access_token: keepOrReplaceSecret(fd, "access_token", prev?.access_token),
      refresh_token: keepOrReplaceSecret(fd, "refresh_token", prev?.refresh_token),
      api_version: String(fd.get("api_version") || "2024-06-01").trim(),
      shop_no: Math.max(1, Math.floor(Number(fd.get("shop_no") || 1))),
    };
    const rate = Math.max(0, Math.min(90, Math.floor(Number(fd.get("default_commission_rate") || 10))));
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
const productSchema = z.object({
  name: z.string().trim().min(1, "상품명을 입력하세요."),
  product_code: z.string().optional(),
  category_id: z.string().optional(),
  retail_price: z.coerce.number().int().min(0).default(0),
  price: z.coerce.number().int().min(0, "판매가를 입력하세요."),
  supply_price: z.coerce.number().int().min(0).default(0),
  stock: z.coerce.number().int().min(0).default(0),
  summary: z.string().optional(),
  description: z.string().optional(),
  main_image_url: z.string().optional(),
  additional_image_urls: z.string().optional(),
  shipping_fee_type: z.enum(["free", "fixed", "conditional"]).default("conditional"),
  shipping_fee: z.coerce.number().int().min(0).default(0),
  shipping_info: z.string().optional(),
  brand: z.string().optional(),
  manufacturer: z.string().optional(),
  origin: z.string().optional(),
  model_name: z.string().optional(),
  keywords: z.string().optional(),
  option_name: z.string().optional(),
  option_values: z.string().optional(),
  commission_rate: z.coerce.number().int().min(0).max(90).optional(),
  display_status: z.enum(["displayed", "hidden"]).default("displayed"),
  sell_status: z.enum(["selling", "stopped", "soldout"]).default("selling"),
  sync_cafe24: z.string().optional(), // "on"이면 등록 즉시 카페24 동기화
});

export async function createProductAction(
  _prev: ActionState,
  fd: FormData
): Promise<ActionState> {
  const admin = await requireRole("admin");
  const parsed = productSchema.safeParse({
    name: fd.get("name"),
    product_code: fd.get("product_code") || undefined,
    category_id: fd.get("category_id") || undefined,
    retail_price: fd.get("retail_price") || 0,
    price: fd.get("price"),
    supply_price: fd.get("supply_price") || 0,
    stock: fd.get("stock") || 0,
    summary: fd.get("summary") || undefined,
    description: fd.get("description") || undefined,
    main_image_url: fd.get("main_image_url") || undefined,
    additional_image_urls: fd.get("additional_image_urls") || undefined,
    shipping_fee_type: fd.get("shipping_fee_type") || "conditional",
    shipping_fee: fd.get("shipping_fee") || 0,
    shipping_info: fd.get("shipping_info") || undefined,
    brand: fd.get("brand") || undefined,
    manufacturer: fd.get("manufacturer") || undefined,
    origin: fd.get("origin") || undefined,
    model_name: fd.get("model_name") || undefined,
    keywords: fd.get("keywords") || undefined,
    option_name: fd.get("option_name") || undefined,
    option_values: fd.get("option_values") || undefined,
    commission_rate: fd.get("commission_rate") || undefined,
    display_status: fd.get("display_status") || "displayed",
    sell_status: fd.get("sell_status") || "selling",
    sync_cafe24: fd.get("sync_cafe24") || undefined,
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] = i.message;
    return { ok: false, message: "입력값을 확인하세요.", fieldErrors };
  }
  const d = parsed.data;

  const options: ProductOption[] = [];
  if (d.option_name && d.option_values) {
    const values = d.option_values.split(",").map((v) => v.trim()).filter(Boolean);
    if (values.length > 0) options.push({ name: d.option_name, values });
  }
  const additional = (d.additional_image_urls || "")
    .split(/[\n,]/).map((u) => u.trim()).filter(Boolean);
  const keywords = (d.keywords || "")
    .split(/[\n,]/).map((k) => k.trim()).filter(Boolean);

  const productId = genId();
  const defaultRate = getDb().settings.shorts_commerce_default_commission_rate ?? 10;

  tx((db) => {
    const code = (d.product_code || "").trim() || `SC-${Date.now().toString().slice(-8)}`;
    const product: Product = {
      id: productId,
      product_code: code,
      cafe24_product_no: null,
      name: d.name,
      category_id: d.category_id ?? null,
      retail_price: d.retail_price,
      price: d.price,
      supply_price: d.supply_price,
      stock: d.stock,
      options,
      summary: d.summary ?? "",
      description: d.description ?? "",
      main_image_url: d.main_image_url ?? "",
      additional_image_urls: additional,
      shipping_fee_type: d.shipping_fee_type,
      shipping_fee: d.shipping_fee,
      shipping_info: d.shipping_info ?? "",
      brand: d.brand ?? null,
      manufacturer: d.manufacturer ?? null,
      origin: d.origin ?? null,
      model_name: d.model_name ?? null,
      keywords,
      display_status: d.display_status,
      sell_status: d.sell_status,
      commission_rate: d.commission_rate ?? defaultRate,
      cafe24_sync_status: "not_synced",
      cafe24_synced_at: null,
      cafe24_sync_error: null,
      cafe24_mode: null,
      created_at: now(),
      updated_at: now(),
      created_by: admin.id,
    };
    db.products.push(product);
    audit(db, { actorId: admin.id, action: "create_product", targetTable: "products", targetId: product.id });
  });

  // 등록 즉시 카페24 동기화 (옵션 체크 시)
  if (d.sync_cafe24 === "on") {
    await syncProductToCafe24(productId);
  }

  revalidatePath("/admin/products");
  redirect("/admin/products");
}

// 내부 동기화 헬퍼 (액션/직접 호출 공용)
async function syncProductToCafe24(productId: string): Promise<void> {
  const db = getDb();
  const product = db.products.find((p) => p.id === productId);
  if (!product) return;
  // 진행중 표시
  tx((d) => {
    const p = d.products.find((x) => x.id === productId);
    if (p) { p.cafe24_sync_status = "pending"; p.updated_at = now(); }
  });
  const result = await cafe24CreateProduct(db.settings.cafe24, product);
  tx((d) => {
    const p = d.products.find((x) => x.id === productId);
    if (!p) return;
    if (result.ok) {
      p.cafe24_sync_status = "synced";
      p.cafe24_product_no = result.cafe24_product_no;
      p.cafe24_synced_at = now();
      p.cafe24_sync_error = null;
      p.cafe24_mode = result.mode;
    } else {
      p.cafe24_sync_status = "failed";
      p.cafe24_sync_error = result.error;
      p.cafe24_mode = result.mode;
    }
    p.updated_at = now();
    audit(d, { actorId: null, action: "cafe24_sync", targetTable: "products", targetId: productId, after: { ok: result.ok, mode: result.mode } });
  });
}

export async function syncProductToCafe24Action(fd: FormData): Promise<void> {
  await requireRole("admin");
  const id = String(fd.get("product_id") || "");
  if (id) await syncProductToCafe24(id);
  revalidatePath("/admin/products");
}

export async function toggleProductDisplayAction(fd: FormData): Promise<void> {
  await requireRole("admin");
  const id = String(fd.get("product_id") || "");
  tx((db) => {
    const p = db.products.find((x) => x.id === id);
    if (p) { p.display_status = p.display_status === "displayed" ? "hidden" : "displayed"; p.updated_at = now(); }
  });
  revalidatePath("/admin/products");
}

export async function deleteProductAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const id = String(fd.get("product_id") || "");
  tx((db) => {
    db.products = db.products.filter((p) => p.id !== id);
    // 연동된 쇼츠에서도 제거
    for (const s of db.creator_shorts_links) {
      s.linked_product_ids = s.linked_product_ids.filter((pid) => pid !== id);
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
  if (!Number.isSafeInteger(subs) || subs < 0) return { ok: false, message: "구독자 수를 확인하세요.", fieldErrors: { subscriber_count: "0 이상의 숫자로 입력하세요." } };
  tx((db) => {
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
  });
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
      if (s.channel_id === id) s.channel_id = null;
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
  const shortsHost = new URL(shortsUrl).hostname.toLowerCase();
  if (shortsHost !== "youtu.be" && shortsHost !== "youtube.com" && !shortsHost.endsWith(".youtube.com")) {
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
    const validIds = productIds.filter((id) => db.products.some((p) => p.id === id && isSellable(p)));
    const status = validIds.length > 0 ? "linked" : "draft";
    if (editId) {
      const link = db.creator_shorts_links.find(
        (s) => s.id === editId && s.creator_id === user.id
      );
      if (link) {
        link.shorts_url = shortsUrl;
        link.title = title;
        link.content_note = contentNote;
        link.channel_id = channelId;
        link.linked_product_ids = validIds;
        link.status = status;
        link.updated_at = now();
      }
    } else {
      const link: CreatorShortsLink = {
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
      db.creator_shorts_links.push(link);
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
  if (!courier || !trackingNo) return;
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
    if (status === "shipped" && !o.shipped_at) o.shipped_at = now();
    if (status === "delivered") {
      if (!o.shipped_at) o.shipped_at = now();
      creditCommerceCommission(db, o);
    }
    o.updated_at = now();
    audit(db, { actorId: admin.id, action: `order_status_${status}`, targetTable: "product_orders", targetId: id, before: { status: before } });
  });
  revalidatePath("/admin/products/orders");
}
