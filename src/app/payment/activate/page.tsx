import { redirect } from "next/navigation";
import { CircleCheck, ReceiptText } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { roleHome } from "@/lib/routes";
import { ROLE_LABELS } from "@/lib/schema";
import { LinkButton } from "@/components/ui";
import { AccountPage } from "@/components/marketing/account-page";
import { activeDeposit, canCancelPendingPayment } from "@/lib/payment/methods";
import { AuthEntry } from "@/components/marketing/auth-entry";
import { SignupCheckout } from "@/components/mock-checkout";
import { paymentProviderReady } from "@/lib/payment/provider";
import { SubmitButton } from "@/components/form";
import { retrySignupPaymentAction } from "@/lib/actions/payment-actions";
import { isProMember, GENERAL_MEMBER_LABEL, PRO_MEMBER_LABEL } from "@/lib/membership";

export default async function ActivatePage({ searchParams }: { searchParams: Promise<{ method?: string; cancelled?: string }> }) {
  const { method, cancelled } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const db = getDb();
  const isCreator = user.role === "creator";
  const done = isCreator ? isProMember(db, user) : user.status === "active";
  if (done) {
    return (
      <AccountPage title={isCreator ? `${PRO_MEMBER_LABEL}이 되었습니다!` : "가입이 완료되었습니다!"} symbol={<CircleCheck size={48}/>}>
        <p>이제 모든 기능을 이용할 수 있어요.</p>
        <div><LinkButton href={roleHome(user.role)} className="w-full">대시보드로 이동</LinkButton></div>
      </AccountPage>
    );
  }

  // 이미 낸 가입비를 중복 결제하지 않도록 회원 등급 확인을 안내한다.
  const alreadyPaid = db.payments.some((p) => p.user_id === user.id && p.payment_type === "signup_fee" && p.status === "paid");
  if (alreadyPaid) {
    return (
      <AccountPage title="가입비 결제 기록이 있습니다" symbol={<ReceiptText size={46}/>}>
        <p>이미 가입비를 결제한 기록이 있어 다시 결제하지 않습니다. 회원 등급 확인이 필요하시면 문의하기로 연락해 주세요.</p>
        <div><LinkButton href={roleHome(user.role)} className="w-full">대시보드로 이동</LinkButton></div>
      </AccountPage>
    );
  }
  const currentFee = db.settings.fees[user.role]?.signup_fee_amount ?? 0;
  const payment = db.payments.find(
    (p) =>
      p.user_id === user.id &&
      p.payment_type === "signup_fee" &&
      p.status === "pending" &&
      p.amount === currentFee
  );
  const laterLink = isCreator ? (
    <LinkButton href="/creator" variant="outline" className="mt-3 w-full">{GENERAL_MEMBER_LABEL}으로 계속 둘러보기</LinkButton>
  ) : null;

  if (payment?.metadata_json.provider_payment_id_pending) {
    redirect(`/payment/${encodeURIComponent(payment.id)}?next=/payment/activate`);
  }
  const roleName = ROLE_LABELS[user.role] ?? user.role;
  const ready = paymentProviderReady() && user.role === "creator" && user.status === "active" && (!payment || payment.provider === "mock");
  const orderName = `${roleName} 가입비`;
  const deposit = payment ? activeDeposit(payment) : null;
  const lastPayment = [...db.payments]
    .filter(p => p.user_id === user.id && p.payment_type === "signup_fee")
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];

  return (
    <AuthEntry mode="payment">
      <AccountPage title={isCreator ? `${PRO_MEMBER_LABEL}으로 전환하기` : "가입비 결제 안내"}>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
          {isCreator
            ? `지금은 ${GENERAL_MEMBER_LABEL}입니다. 가입비를 한 번 결제하면 캠페인 참여와 출금, 영상 제작 의뢰, 쇼츠 커머스와 멘티 초대를 이용할 수 있어요.`
            : "서비스 이용을 시작하려면 가입비를 결제해 주세요."}
        </p>
        {lastPayment?.status === "failed" && <p role="status" className="mt-3 text-sm text-red-700">이전 결제를 완료하지 못했습니다. 결제 수단을 다시 선택하세요.</p>}
        {currentFee === 0 || !db.settings.fees[user.role]?.signup_fee_enabled ? (
          <form action={retrySignupPaymentAction} className="mt-5">
            <SubmitButton className="w-full">가입비 없이 시작하기</SubmitButton>
          </form>
        ) : (
          <>
            {payment?.deposit && !deposit && <p role="status" className="mt-3 text-sm text-red-700">입금 기한이 지났습니다. 결제 수단을 다시 선택하세요.</p>}
            {cancelled === "1" && !payment && lastPayment?.metadata_json.cancel_reason === "user_cancelled" &&
              <p role="status" className="mt-3 text-sm font-semibold text-brand-purple">이전 주문을 취소했어요. 결제 수단을 다시 선택해 주세요.</p>}
            <SignupCheckout key={`${payment?.id}-${deposit?.reference}-${method}`} amount={currentFee} orderName={orderName}
              ready={ready} startAction={retrySignupPaymentAction} pendingId={payment?.id} deposit={deposit}
              gift={method === "gift_certificate"} canCancel={ready && !!payment && canCancelPendingPayment(payment)} />
          </>
        )}
        {laterLink ?? <LinkButton href="/" variant="outline" className="mt-3 w-full">홈으로</LinkButton>}
      </AccountPage>
    </AuthEntry>
  );
}
