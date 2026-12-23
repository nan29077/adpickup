"use server";
// 대행사 포인트

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { tx } from "../db";
import { requireAdmin, requireRole } from "../auth";
import { addPointTx, audit, createPayment, notifyUser } from "../services";
import { isAgency, pointBalance, validPointCharge } from "../agency";
import { checkoutPath, paymentSelection } from "../payment/methods";
import { paymentProviderReady } from "../payment/provider";
import type { ActionState } from "@/components/form";

// === 대행사: 포인트 충전 → 가상계좌·상품권 결제 ==============================
export async function chargePointsAction(fd: FormData): Promise<void> {
  const user = await requireRole("advertiser");
  const selection = paymentSelection(fd);
  if (!selection || fd.has("voucher")) redirect("/agency/points?error=method");
  if (!paymentProviderReady()) redirect("/agency/points?error=unavailable");
  const amount = Number(fd.get("amount") || 0);
  if (!validPointCharge(amount)) redirect("/agency/points?error=amount");
  const paymentId = tx((db) => {
    const payment = createPayment(db, { userId: user.id, paymentType: "point_charge", amount });
    audit(db, { actorId: user.id, action: "point_charge_request", targetTable: "payments", targetId: payment.id, after: { amount } });
    return payment.id;
  });
  redirect(checkoutPath(paymentId, "/agency/points", selection));
}

// === 관리자: 포인트 조정 (환불, 오류 정정). 사유와 함께 원장에 남긴다 =============
export async function adjustPointsAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = String(fd.get("id") || "");
  const direction = String(fd.get("direction") || "");
  const amount = Number(fd.get("amount") || 0);
  const memo = String(fd.get("memo") || "").trim();
  if (direction !== "add" && direction !== "deduct") return { ok: false, message: "지급 또는 차감을 선택하세요." };
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 100_000_000) {
    return { ok: false, message: "포인트를 확인하세요.", fieldErrors: { amount: "1P 이상 1억P 이하의 정수로 입력하세요." } };
  }
  if (memo.length < 2 || memo.length > 200) {
    return { ok: false, message: "조정 사유를 입력하세요.", fieldErrors: { memo: "2~200자로 입력하세요." } };
  }
  const result = tx<ActionState>((db) => {
    const agency = db.profiles.find((p) => p.id === id);
    if (!agency || !isAgency(agency)) return { ok: false, message: "대행사를 찾을 수 없습니다." };
    const balance = pointBalance(db, id);
    if (direction === "deduct" && amount > balance) {
      return { ok: false, message: `잔액(${balance.toLocaleString("ko-KR")}P)보다 많이 차감할 수 없습니다.` };
    }
    const signed = direction === "add" ? amount : -amount;
    const entry = addPointTx(db, { advertiserId: id, type: "adjustment", amount: signed, memo: `관리자 조정: ${memo}` });
    const text = `${signed > 0 ? "+" : ""}${signed.toLocaleString("ko-KR")}P`;
    if (agency.status !== "withdrawn") {
      notifyUser(db, { recipientId: id, title: "포인트가 조정되었습니다", message: `${text} · ${memo}`, link: "/agency/points" });
    }
    audit(db, { actorId: admin.id, action: "adjust_points", targetTable: "point_transactions", targetId: entry.id, before: { balance }, after: { balance: entry.balance_after, memo } });
    return { ok: true, message: `${text} 조정했습니다. 현재 잔액 ${entry.balance_after.toLocaleString("ko-KR")}P` };
  });
  if (result.ok) {
    revalidatePath("/admin/points");
    revalidatePath(`/admin/members/${id}`);
  }
  return result;
}
