"use server";

import { redirect } from "next/navigation";
import { tx } from "../db";
import { requireRole } from "../auth";
import { createPayment } from "../services";

// === ADVERTISER: 포인트 충전 (5.4) -> Mock 결제 =======================
export async function chargePointsAction(fd: FormData): Promise<void> {
  const user = await requireRole("advertiser");
  // 프리셋 또는 직접 입력
  const preset = Math.floor(Number(fd.get("preset") || 0));
  const custom = Math.floor(Number(fd.get("custom") || 0));
  const amount = preset > 0 ? preset : custom;
  // 최소 1,000원 ~ 최대 1억원, 정수만 허용 (Infinity/지수 표기 등 비정상 값 차단)
  // 최소 1,000원 ~ 최대 1억원, 1,000원 단위 정수만 허용 (화면 안내와 같은 기준)
  if (!Number.isSafeInteger(amount) || amount < 1000 || amount > 100_000_000 || amount % 1000 !== 0) {
    redirect("/advertiser/points?error=amount");
  }

  let pid = "";
  tx((db) => {
    const payment = createPayment(db, {
      userId: user.id,
      paymentType: "point_charge",
      amount,
    });
    pid = payment.id;
  });
  redirect(`/payment/${pid}?next=/advertiser/points`);
}
