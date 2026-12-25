import type { CheckoutOrder, Database, OrderPurpose } from "../schema";
import { canPay } from "./access";
import { isProMember } from "../membership";
import { validPointCharge } from "../agency";
import { CREDIT_WON } from "../credit";
import { getAiShortsSettings } from "../ai/settings";
import { paymentSelection } from "./methods";
import { genId } from "../crypto";

export function isOrderPurpose(value: unknown): value is OrderPurpose {
  return value === "signup_fee" || value === "credit_charge" || value === "point_charge";
}

// 미결제 주문서에는 사용자가 입력한 상품권 번호나 계좌 정보를 받지 않는다.
export function saveCheckoutOrder(db: Database, userId: string, fd: FormData): CheckoutOrder | null {
  const purpose = fd.get("purpose");
  const user = db.profiles.find(p => p.id === userId);
  const selection = paymentSelection(fd);
  if (!isOrderPurpose(purpose) || !user || !canPay(user, purpose) || !selection) return null;
  const allowed = ["purpose", "amount", "method", "gift_kind", "gift_mode", "credits"];
  for (const [name, value] of fd) {
    if (name.startsWith("$ACTION_")) continue;
    if (!allowed.includes(name) || typeof value !== "string" || fd.getAll(name).length !== 1) return null;
  }
  const raw = fd.get("amount");
  if (typeof raw !== "string" || !/^[1-9]\d{0,8}$/.test(raw)) return null;
  const amount = Number(raw);
  let credits: number | undefined;
  if (purpose === "signup_fee") {
    if (isProMember(db, user) || amount !== db.settings.fees.creator.signup_fee_amount ||
        db.payments.some(p => p.user_id === userId && p.payment_type === purpose && p.status === "paid")) return null;
  } else if (purpose === "point_charge") {
    if (!validPointCharge(amount)) return null;
  } else {
    // 충전 서비스 이용 여부와 별개로 견적을 저장할 수 있다. 크레딧 지급은 하지 않는다.
    if (amount < 1000 || amount > 1_000_000 || amount % 100 !== 0) return null;
    const product = getAiShortsSettings(db).charge_products.find(p => p.won === amount);
    credits = amount / CREDIT_WON + Math.max(0, Math.floor(product?.bonus ?? 0));
    if (!Number.isSafeInteger(credits) || fd.get("credits") !== String(credits)) return null;
  }
  const orders = db.checkout_orders ??= [];
  const own = orders.filter(o => o.user_id === userId && o.purpose === purpose);
  const existing = own.find(o => !o.cancelled_at && o.amount === amount && o.credits === credits &&
    JSON.stringify(o.selection) === JSON.stringify(selection));
  if (existing) return existing;
  const order: CheckoutOrder = {
    id: genId(), user_id: userId, purpose, selection, amount, credits,
    created_at: new Date().toISOString(), cancelled_at: null,
  };
  // 결제 내역은 건드리지 않고 항목별 최근 주문서 20건만 보관한다.
  const expired = new Set(own.slice(19));
  db.checkout_orders = [order, ...orders.filter(o => !expired.has(o))];
  return order;
}

export function cancelCheckoutOrder(db: Database, userId: string, id: string) {
  const order = db.checkout_orders?.find(o => o.id === id && o.user_id === userId);
  const owner = db.profiles.find(p => p.id === userId);
  if (!order || !owner || !canPay(owner, order.purpose)) return null;
  order.cancelled_at ??= new Date().toISOString();
  return order;
}
