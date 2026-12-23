"use server";
// AI 제작 크레딧

import { redirect } from "next/navigation";
import { tx } from "../db";
import { requireRole } from "../auth";
import { createPayment, audit } from "../services";
import { CREDIT_WON } from "../credit";
import { creditChargeAllowed, getAiShortsSettings } from "../ai/settings";
import { checkoutPath, paymentSelection } from "../payment/methods";
import { paymentProviderReady } from "../payment/provider";

// === CREATOR: 크레딧 충전 → 결제 (스위치 OFF·AI 미준비면 충전 불가) ======================
export async function chargeCreditAction(fd: FormData): Promise<void> {
  const user = await requireRole("creator");
  const selection = paymentSelection(fd);
  if (!selection || fd.has("voucher")) redirect("/creator/credit?error=method");
  if (!paymentProviderReady()) redirect("/creator/credit?error=unavailable");
  const productId = String(fd.get("product_id") || "");
  const custom = Number(fd.get("custom_won") || 0);

  let pid = "";
  let error = "";
  tx((db) => {
    // 스위치 ON·대상 + 대본 AI 준비까지 확인 (쓸 수 없는 기능에 돈을 받지 않는다)
    if (!creditChargeAllowed(db, user).ok) {
      error = "closed";
      return;
    }
    const settings = getAiShortsSettings(db);
    const product = settings.charge_products.find((p) => p.id === productId);
    let won = 0;
    let bonus = 0;
    if (product) {
      won = product.won;
      bonus = Math.max(0, Math.floor(product.bonus));
    } else {
      // 직접 입력: 1,000원 ~ 1,000,000원, 100원 단위
      if ((productId && productId !== "custom") || !Number.isSafeInteger(custom) ||
          custom < 1_000 || custom > 1_000_000 || custom % 100 !== 0) {
        error = "amount";
        return;
      }
      won = custom;
    }
    const credit = Math.floor(won / CREDIT_WON);
    const payment = createPayment(db, {
      userId: user.id,
      paymentType: "credit_charge",
      amount: won,
      // 결제 시점의 환산 기준을 기록 (나중에 상품 구성을 바꿔도 이 결제는 이 기준으로 지급)
      metadata: { credit, bonus, won_per_credit: CREDIT_WON, product_id: product?.id ?? "custom" },
    });
    audit(db, { actorId: user.id, action: "credit_charge_request", targetTable: "payments", targetId: payment.id, after: { won, credit, bonus } });
    pid = payment.id;
  });
  if (error === "closed") redirect("/creator/credit?error=closed");
  if (error === "amount") redirect("/creator/credit?error=amount");
  redirect(checkoutPath(pid, "/creator/credit", selection));
}
