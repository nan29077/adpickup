import type {Payment} from "../schema";

export const methodLabels = { virtual_account:"가상계좌", gift_certificate:"상품권" } as const;
export type PaymentMethod = keyof typeof methodLabels;
export type Deposit = { reference: string; expiresAt: string };
export function isPaymentMethod(method: string): method is PaymentMethod {
  return method === "virtual_account" || method === "gift_certificate";
}
export function activeDeposit(p: Payment, time=Date.now()) {
  return p.status==="pending" && p.method==="virtual_account" && p.deposit && Date.parse(p.deposit.expiresAt)>time ? p.deposit : null;
}
export function previewVoucher(id:string) {
  return "SC-TEST-" + id.slice(-8).toUpperCase();
}
export function paymentStage(p:Payment) {
  if (p.status!=="pending" || !p.deposit) return p.status;
  return activeDeposit(p) ? "waiting_deposit" : "deposit_expired";
}
