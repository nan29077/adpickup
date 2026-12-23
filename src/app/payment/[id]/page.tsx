import { redirect } from "next/navigation";
import { CircleCheck, CircleX, ReceiptText } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { canPay } from "@/lib/payment/access";
import { getDb } from "@/lib/db";
import { LinkButton } from "@/components/ui";
import { AccountPage } from "@/components/marketing/account-page";
import { activeDeposit, approvedSelection, canCancelPendingPayment, isGiftKind, isGiftMode, isPaymentMethod, paymentMethodLabel, paymentStartPath } from "@/lib/payment/methods";
import { AuthEntry } from "@/components/marketing/auth-entry";
import { confirmPaymentAction } from "@/lib/actions/payment-actions";
import { SubmitButton } from "@/components/form";
import { creditChargeAllowed } from "@/lib/ai/settings";
import { formatKRW, formatPoint } from "@/lib/money";
import { MockCheckout } from "@/components/mock-checkout";
import { paymentProviderReady } from "@/lib/payment/provider";
import { PAYMENT_TYPE_LABELS } from "@/lib/labels";
import { isInternalPath } from "@/lib/url";

export default async function CheckoutPage({
  params: paramsP,
  searchParams: searchParamsP,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ next?: string; method?: string; gift_mode?: string; gift_kind?: string }>;
}) {
  const searchParams = await searchParamsP;
  const params = await paramsP;
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const db = getDb();
  const payment = db.payments.find((p) => p.id === params.id);
  // 외부 URL/위험 스킴 차단: 사이트 내부 경로만 허용
  const next = typeof searchParams.next === "string" && isInternalPath(searchParams.next) ? searchParams.next : "/";

  if (!payment || payment.user_id !== user.id) {
    return (
      <AccountPage title="결제 정보를 찾을 수 없습니다" symbol={<ReceiptText size={44}/>}>
        <div><LinkButton href={next} className="w-full">돌아가기</LinkButton></div>
      </AccountPage>
    );
  }

  const orderName = PAYMENT_TYPE_LABELS[payment.payment_type] ?? "결제";
  const metadata = payment.metadata_json as { credit?: number; bonus?: number; cancel_reason?: string };
  if (payment.status === "pending") {
    const deposit = activeDeposit(payment);
    const charge = payment.payment_type === "credit_charge" ? creditChargeAllowed(db, user) : null;
    const ready = paymentProviderReady() && payment.provider === "mock"
      && canPay(user, payment.payment_type) && charge?.ok !== false;
    if (payment.metadata_json.provider_payment_id_pending) {
      return <AccountPage title="결제 반영 대기" symbol={<ReceiptText size={44} />}>
        <p>{orderName} · {formatKRW(payment.amount)} · {paymentMethodLabel(payment)}</p>
        <p>승인이 완료되었지만 아직 계정에 반영되지 않았습니다. 다시 결제하거나 입금하지 마세요.</p>
        {ready && approvedSelection(payment) ? (
          <form action={confirmPaymentAction}>
            <input type="hidden" name="payment_id" value={payment.id} />
            <input type="hidden" name="retry_apply" value="1" />
            <SubmitButton className="w-full">승인 내역 다시 반영하기</SubmitButton>
          </form>
        ) : <p>운영팀에 결제 내역 확인을 요청해 주세요.</p>}
        <LinkButton href={next === "/payment/activate" ? "/creator" : next} variant="outline" className="w-full">돌아가기</LinkButton>
      </AccountPage>;
    }
    const { method, gift_mode, gift_kind } = searchParams;
    const initialChoice = isPaymentMethod(method) && method === "gift_certificate" && isGiftMode(gift_mode) && isGiftKind(gift_kind)
      ? { method, giftMode: gift_mode, giftKind: gift_kind } as const : undefined;
    return (
      <AuthEntry mode={payment.payment_type === "point_charge" ? "points" : "payment"}>
        <AccountPage title={`${orderName} 결제`}>
          {payment.payment_type === "credit_charge" && (
            <div className="mt-4 text-sm text-[var(--muted)]">
              충전 크레딧 <b className="text-[var(--ink)]">{Number(metadata.credit ?? 0).toLocaleString("ko-KR")}크레딧</b>
              {Number(metadata.bonus ?? 0) > 0 && (
                <> + 보너스 <b className="text-brand-purple">{Number(metadata.bonus).toLocaleString("ko-KR")}크레딧</b></>
              )}
              <span className="mt-1 block text-xs">1크레딧 = 10원 · AI 숏츠 제작 전용 · 현금 출금 불가</span>
            </div>
          )}
          {payment.payment_type === "point_charge" && (
            <p className="mt-4 text-sm text-[var(--muted)]">
              충전 포인트 <b className="text-[var(--ink)]">{formatPoint(payment.amount)}</b> · 광고 등록에 사용합니다.
            </p>
          )}
          <MockCheckout key={payment.deposit?.reference ?? payment.id} deposit={deposit}
            canCancel={paymentProviderReady() && canPay(user, payment.payment_type) && canCancelPendingPayment(payment)}
            depositExpired={!!payment.deposit && !deposit} initialChoice={initialChoice}
            paymentId={payment.id} amount={payment.amount} orderName={orderName} ready={ready}
            blockedReason={charge?.reason} />
          <LinkButton href={payment.payment_type === "signup_fee" ? "/payment/activate" : next}
            variant="ghost" className="mt-2 w-full">{payment.payment_type === "signup_fee" ? "결제 수단 선택으로 돌아가기" : "돌아가기"}</LinkButton>
        </AccountPage>
      </AuthEntry>
    );
  }

  const titles = {
    paid: "결제가 완료되었습니다!",
    refunded: "환불이 완료되었습니다.",
    cancelled: "결제가 취소되었습니다.",
    failed: "결제에 실패했습니다.",
  };
  const failed = payment.status === "failed";
  const paid = payment.status === "paid";
  const restart = payment.status === "cancelled" && metadata.cancel_reason === "user_cancelled";
  const restartPath = paymentStartPath(payment.payment_type) ?? next;
  const symbol = paid ? <CircleCheck size={48}/> : payment.status === "refunded"
    ? <ReceiptText size={48}/> : <CircleX size={48} className={failed ? "text-red-600" : "text-[var(--muted)]"}/>;

  return (
    <AccountPage title={titles[payment.status]} symbol={symbol}>
      <p>{orderName} · {formatKRW(payment.amount)}</p>
      {payment.method && <p>{paymentMethodLabel(payment)}{payment.provider === "mock" && " · 모의 결제"}</p>}
      {payment.status === "cancelled" && (
        <p>{payment.payment_type === "credit_charge" && metadata.cancel_reason === "ai_shorts_closed"
          ? "현재 AI 숏츠 제작이 운영 중이 아니어서 크레딧 충전을 진행할 수 없습니다. 청구된 금액은 없습니다."
          : restart ? "취소된 주문은 사용할 수 없어요. 결제 수단을 다시 선택해 주세요." : "청구된 금액은 없습니다."}</p>
      )}
      {failed && <p>다시 시도해 주세요.</p>}
      <div>
        <LinkButton href={restart ? restartPath : failed && payment.payment_type === "signup_fee" ? "/payment/activate" : next} className="w-full">
          {restart ? "결제 다시 시작하기" : failed ? "다시 시도" : paid ? "계속하기" : "돌아가기"}
        </LinkButton>
      </div>
    </AccountPage>
  );
}
