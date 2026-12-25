import type { CheckoutOrder, Payment } from "../schema";

export const orderPaths = {
  signup_fee: "/creator/upgrade", credit_charge: "/creator/credit", point_charge: "/agency/points",
} as const;

export function selectionLabel(selection: PaymentSelection) {
  if (selection.method === "virtual_account") return "가상계좌";
  return `${giftKinds[selection.gift_kind]} · ${selection.gift_mode === "purchase" ? "구매" : "보유 PIN 사용"}`;
}

export function nextGiftStep(order: CheckoutOrder) {
  const { selection, gift_preview: gift } = order;
  if (order.cancelled_at || selection.method !== "gift_certificate" || gift?.used_at) return null;
  if (selection.gift_mode === "purchase" && !gift?.purchased_at) return "purchase";
  return gift?.registered_at ? "use" : "register";
}

export function bankStage(order: CheckoutOrder, now = Date.now()) {
  if (order.selection.method !== "virtual_account") return null;
  if (order.cancelled_at) return "cancelled";
  if (!order.bank_preview) return "unissued";
  if (order.bank_preview.confirmed_at) return "confirmed";
  return Date.parse(order.bank_preview.expires_at) > now ? "waiting" : "expired";
}

/** 상세와 내역에서 상태 표시와 다음 자동 갱신 시점을 같은 서버 시각으로 계산한다. */
export function bankTiming(orders: CheckoutOrder[], now = Date.now()) {
  const expiry = Math.min(...orders.flatMap(o => bankStage(o, now) === "waiting" && o.bank_preview
    ? [Date.parse(o.bank_preview.expires_at)] : []));
  return { now, remaining: Number.isFinite(expiry) ? expiry - now : null };
}

const bankLabels = {
  unissued: "발급 전", waiting: "입금 대기", confirmed: "모의 입금 확인", expired: "입금 기한 만료", cancelled: "취소됨",
};

export function orderStatus(order: CheckoutOrder, now = Date.now()) {
  if (order.cancelled_at) return "취소됨";
  const bank = bankStage(order, now);
  if (bank) return bankLabels[bank];
  if (order.gift_preview?.used_at) return "모의 사용 완료";
  if (order.gift_preview?.registered_at) return "테스트 PIN 등록";
  return nextGiftStep(order) === "purchase" ? "구매 전" : "PIN 입력 대기";
}

export const methodLabels = { virtual_account: "가상계좌", gift_certificate: "상품권" } as const;
export const giftKinds = { lotte: "롯데상품권", emart: "이마트상품권", partner: "기타 제휴 상품권" } as const;
export type GiftKind = keyof typeof giftKinds;
export type GiftMode = "purchase" | "pin";
export type PaymentMethod = keyof typeof methodLabels;
export type PaymentSelection =
  | { method: "virtual_account" }
  | { method: "gift_certificate"; gift_mode: GiftMode; gift_kind: GiftKind };
export type Deposit = { reference: string; expiresAt: string };

export function isPaymentMethod(method: unknown): method is PaymentMethod {
  return method === "virtual_account" || method === "gift_certificate";
}

export function isGiftKind(kind: unknown): kind is GiftKind {
  return typeof kind === "string" && Object.hasOwn(giftKinds, kind);
}

export function isGiftMode(mode: unknown): mode is GiftMode {
  return mode === "purchase" || mode === "pin";
}

/** 이미 승인된 주문은 새 계좌나 상품권을 받지 않고 저장된 수단으로만 반영을 재시도한다. */
export function approvedSelection(payment: Payment): PaymentSelection | null {
  const { provider_payment_id_pending, gift_mode, gift_kind } = payment.metadata_json;
  if (payment.status !== "pending" || typeof provider_payment_id_pending !== "string" || !provider_payment_id_pending) return null;
  if (payment.method === "virtual_account") return { method: payment.method };
  if (payment.method === "gift_certificate" && isGiftMode(gift_mode) && isGiftKind(gift_kind)) {
    return { method: payment.method, gift_mode, gift_kind };
  }
  return null;
}

/** 결제수단과 상품권 종류·사용 방식만 허용한다. PIN은 주문 승인 단계에서 별도로 대조한다. */
export function paymentSelection(fd: FormData): PaymentSelection | null {
  const method = fd.get("method");
  if (fd.getAll("method").length !== 1 || !isPaymentMethod(method)) return null;
  if (method === "virtual_account") {
    return fd.has("gift_kind") || fd.has("gift_mode") ? null : { method };
  }
  const kind = fd.get("gift_kind");
  const mode = fd.get("gift_mode");
  if (fd.getAll("gift_kind").length !== 1 || fd.getAll("gift_mode").length !== 1 ||
      !isGiftKind(kind) || !isGiftMode(mode)) return null;
  return { method, gift_mode: mode, gift_kind: kind };
}

export function checkoutPath(id: string, next: "/creator/credit" | "/agency/points" | "/payment/activate", selection: PaymentSelection) {
  const params = new URLSearchParams({ method: selection.method });
  if (selection.method === "gift_certificate") {
    params.set("gift_mode", selection.gift_mode);
    params.set("gift_kind", selection.gift_kind);
  }
  return `/payment/${encodeURIComponent(id)}?next=${next}&${params}`;
}

export function paymentMethodLabel(payment: Pick<Payment, "method" | "metadata_json">) {
  if (!isPaymentMethod(payment.method)) return "미선택";
  if (payment.method === "gift_certificate") {
    const { gift_kind, gift_mode } = payment.metadata_json ?? {};
    if (isGiftKind(gift_kind) && isGiftMode(gift_mode)) {
      return `${giftKinds[gift_kind]} · ${gift_mode === "purchase" ? "구매 후 충전" : "보유 PIN 등록"}`;
    }
  }
  return methodLabels[payment.method];
}

export function activeDeposit(p: Payment, time = Date.now()) {
  if (p.status !== "pending" || p.method !== "virtual_account" || !p.deposit) return null;
  return Date.parse(p.deposit.expiresAt) > time ? p.deposit : null;
}

/** 승인 요청 중에는 취소·재발급·중복 승인을 막는다. 중단된 요청의 잠금은 10분 후 만료된다. */
export function paymentApprovalLocked(p: Payment, time = Date.now()) {
  const { confirm_lock, confirm_lock_at } = p.metadata_json;
  if (confirm_lock_at == null) return !!confirm_lock;
  const lockAt = Number(confirm_lock_at);
  return !Number.isFinite(lockAt) || lockAt > time - 10 * 60_000;
}

/** 결제 수단을 처음부터 다시 고르는 화면. 이 화면이 없는 결제는 회원이 취소할 수 없다 */
export function paymentStartPath(type: Payment["payment_type"]) {
  switch (type) {
    case "signup_fee": return "/payment/activate";
    case "credit_charge": return "/creator/credit";
    case "point_charge": return "/agency/points";
    default: return null;
  }
}

/** 실제 PG 주문은 계좌 해지·승인 취소 절차가 별도로 필요하므로 모의 주문만 허용한다. */
export function canCancelPendingPayment(p: Payment) {
  return p.provider === "mock" && p.status === "pending" &&
    paymentStartPath(p.payment_type) !== null &&
    p.provider_payment_id == null && p.paid_at == null &&
    p.metadata_json.provider_payment_id_pending == null && !paymentApprovalLocked(p);
}

export function previewVoucher(id: string) {
  return "AP-TEST-" + id.slice(-8).toUpperCase();
}

export function paymentStage(p: Payment) {
  if (p.status !== "pending" || !p.deposit) return p.status;
  return activeDeposit(p) ? "waiting_deposit" : "deposit_expired";
}
