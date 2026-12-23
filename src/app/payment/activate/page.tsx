import { redirect } from "next/navigation";
import { ArrowRight, CircleCheck, Film, Megaphone, ReceiptText, Users } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { roleHome } from "@/lib/routes";
import { LinkButton } from "@/components/ui";
import { AccountPage } from "@/components/marketing/account-page";
import { activeDeposit, canCancelPendingPayment } from "@/lib/payment/methods";
import { CheckoutLayout } from "../checkout-layout";
import { SignupCheckout } from "@/components/mock-checkout";
import { paymentProviderReady } from "@/lib/payment/provider";
import { SubmitButton } from "@/components/form";
import { retrySignupPaymentAction } from "@/lib/actions/payment-actions";
import { isProMember, GENERAL_MEMBER_LABEL, PRO_MEMBER_LABEL } from "@/lib/membership";

function ProBenefits() {
  const benefits = [
    { icon: Megaphone, title: "캠페인 참여와 출금", text: "캠페인에 지원하고 승인된 작업의 수익을 출금할 수 있어요." },
    { icon: Film, title: "영상 제작과 쇼츠 커머스", text: "영상 제작 의뢰를 받고 쇼츠로 상품을 소개할 수 있어요." },
    { icon: Users, title: "멘티 초대", text: "내 추천 코드로 함께 활동할 크리에이터를 초대할 수 있어요." },
  ];
  return (
    <>
      <h2 className="pay-title">프로회원 혜택</h2>
      <ul className="divide-y divide-[var(--line)]">
        {benefits.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex items-start gap-3 py-5">
            <span className="rounded-xl bg-[var(--tint)] p-2.5 text-brand-purple"><Icon size={19} aria-hidden /></span>
            <div>
              <h3 className="text-[15px] font-bold">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">{text}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="pay-hint mb-3">AI 숏츠 제작용 크레딧은 별도로 충전해요.</p>
      <LinkButton href="/#membership" variant="secondary" className="w-full rounded-full">
        가입·결제 안내 <ArrowRight size={16} aria-hidden />
      </LinkButton>
    </>
  );
}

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
  if (payment?.metadata_json.provider_payment_id_pending) {
    redirect(`/payment/${encodeURIComponent(payment.id)}?next=/payment/activate`);
  }
  const ready = paymentProviderReady() && user.role === "creator" && user.status === "active" && (!payment || payment.provider === "mock");
  const orderName = isCreator ? `${PRO_MEMBER_LABEL} 가입비` : "가입비";
  const deposit = payment ? activeDeposit(payment) : null;
  const lastPayment = [...db.payments]
    .filter(p => p.user_id === user.id && p.payment_type === "signup_fee")
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];

  return (
    <CheckoutLayout title={isCreator ? `${PRO_MEMBER_LABEL}으로 전환하기` : "가입비 결제 안내"} ready={ready} summary={<ProBenefits />}>
      <p className="pay-hint">
        {isCreator ? `현재 ${GENERAL_MEMBER_LABEL}입니다. ${PRO_MEMBER_LABEL} 가입비는 한 번만 결제해요.` : "서비스를 이용하려면 가입비를 결제해 주세요."}
      </p>
      {lastPayment?.status === "failed" && <p role="status" className="text-sm text-red-700">이전 결제를 완료하지 못했습니다. 결제 수단을 다시 선택하세요.</p>}
      {currentFee === 0 || !db.settings.fees[user.role]?.signup_fee_enabled ? (
        <form action={retrySignupPaymentAction}>
          <SubmitButton className="pay-submit">가입비 없이 시작하기</SubmitButton>
        </form>
      ) : (
        <>
          {payment?.deposit && !deposit && <p role="status" className="text-sm text-red-700">입금 기한이 지났습니다. 결제 수단을 다시 선택하세요.</p>}
          {cancelled === "1" && !payment && lastPayment?.metadata_json.cancel_reason === "user_cancelled" &&
            <p role="status" className="text-sm font-semibold text-brand-purple">이전 주문을 취소했어요. 결제 수단을 다시 선택해 주세요.</p>}
          <SignupCheckout key={`${payment?.id}-${deposit?.reference}-${method}`} amount={currentFee} orderName={orderName}
            ready={ready} startAction={retrySignupPaymentAction} pendingId={payment?.id} deposit={deposit}
            gift={method === "gift_certificate"} canCancel={ready && !!payment && canCancelPendingPayment(payment)} />
        </>
      )}
      <LinkButton href={isCreator ? "/creator" : "/"} variant="outline" className="w-full rounded-full">
        {isCreator ? `${GENERAL_MEMBER_LABEL}으로 계속 둘러보기` : "홈으로"}
      </LinkButton>
    </CheckoutLayout>
  );
}
