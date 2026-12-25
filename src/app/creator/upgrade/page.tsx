// 일반회원의 프로회원 가입비 결제
import { redirect } from "next/navigation";
import { BadgeCheck, Check, CircleCheck, Film, Megaphone, ReceiptText, ShoppingBag, Users, Wallet } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { Card, LinkButton, PageHeader } from "@/components/ui";
import { SignupCheckout } from "@/components/mock-checkout";
import { PaymentDemoArea } from "@/components/payment-demo";
import { PaymentGuide, PayStep } from "@/components/payment-choice";
import { PaymentHistory } from "@/components/payment-history";
import { retrySignupPaymentAction } from "@/lib/actions/payment-actions";
import { GENERAL_MEMBER_LABEL, isProMember, PRO_MEMBER_LABEL } from "@/lib/membership";
import { formatKRW } from "@/lib/money";
import { activeDeposit, canCancelPendingPayment } from "@/lib/payment/methods";
import { paymentProviderReady } from "@/lib/payment/provider";

export const metadata = { title: "프로 업그레이드 결제" };

const benefits = [
  { Icon: Megaphone, title: "캠페인 참여", text: "숏폼·블로그·Instagram 캠페인에 지원" },
  { Icon: Wallet, title: "수익 출금", text: "승인된 작업의 수익을 출금 신청" },
  { Icon: Film, title: "영상 제작 의뢰", text: "제작 의뢰에 지원하고 결과물 제출" },
  { Icon: ShoppingBag, title: "쇼츠 커머스", text: "쇼츠로 상품을 소개하고 판매 수수료 적립" },
  { Icon: Users, title: "멘티 초대", text: "내 추천 코드로 함께할 크리에이터 초대" },
];

export default async function UpgradePage({ searchParams }: { searchParams: Promise<{ method?: string; cancelled?: string }> }) {
  const { method, cancelled } = await searchParams;
  const user = await requireRole("creator");
  const db = getDb();
  const signups = db.payments.filter(p => p.user_id === user.id && p.payment_type === "signup_fee")
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const pro = isProMember(db, user);
  const available = paymentProviderReady();
  const heading = <PageHeader title="프로 업그레이드 결제"
    description={!available && !pro ? "결제 체험 · 실제 청구나 회원 등급 변경은 없어요." : `가입비를 한 번 결제하면 ${PRO_MEMBER_LABEL}의 모든 기능을 이용할 수 있어요.`} action={<PaymentGuide demo={!available} />} />;

  // 이미 낸 가입비를 중복 결제하지 않도록 회원 등급 확인을 안내한다.
  if (pro || signups.some(p => p.status === "paid")) {
    return (
      <div className="pay-page">
        {heading}
        <Card className="grid justify-items-center gap-3 py-10 text-center sm:py-14">
          {pro ? <CircleCheck size={44} className="text-brand-purple" aria-hidden /> : <ReceiptText size={44} className="text-brand-purple" aria-hidden />}
          <h2 className="text-xl font-bold">{pro ? `이미 ${PRO_MEMBER_LABEL}이에요` : "가입비 결제 기록이 있습니다"}</h2>
          <p className="text-sm text-[var(--muted)]">{pro
            ? "추가로 결제할 금액이 없어요. 모든 기능을 바로 이용하세요."
            : "이미 가입비를 결제한 기록이 있어 다시 결제하지 않습니다. 회원 등급 확인이 필요하시면 문의하기로 연락해 주세요."}</p>
          <LinkButton href={pro ? "/creator" : "/contact"}>{pro ? "대시보드로 이동" : "문의하기"}</LinkButton>
        </Card>
        <PaymentHistory db={db} userId={user.id} />
      </div>
    );
  }

  const fee = db.settings.fees.creator.signup_fee_amount;
  const payment = signups.find(p => p.status === "pending" && p.amount === fee);
  if (payment?.metadata_json.provider_payment_id_pending) {
    redirect(`/payment/${encodeURIComponent(payment.id)}?next=/payment/activate`);
  }
  const ready = available && (!payment || payment.provider === "mock");
  const deposit = payment ? activeDeposit(payment) : null;
  const last = signups[0];

  return (
    <div className="pay-page">
      {heading}
      {last?.status === "failed" && <p role="status" className="text-sm text-red-700">이전 결제를 완료하지 못했습니다. 결제 수단을 다시 선택하세요.</p>}
      {payment?.deposit && !deposit && <p role="status" className="text-sm text-red-700">입금 기한이 지났습니다. 결제 수단을 다시 선택하세요.</p>}
      {cancelled === "1" && !payment && last?.metadata_json.cancel_reason === "user_cancelled" &&
        <p role="status" className="text-sm font-semibold text-brand-purple">이전 주문을 취소했어요. 결제 수단을 다시 선택해 주세요.</p>}
      <PaymentDemoArea enabled={!ready} scope={`signup.${user.id}`}>
        <SignupCheckout key={`${payment?.id}-${deposit?.reference}-${method}`} amount={fee} orderName="총 결제 금액"
          ready={ready} startAction={retrySignupPaymentAction} pendingId={payment?.id} deposit={deposit}
          gift={method === "gift_certificate"} canCancel={ready && !!payment && canCancelPendingPayment(payment)}>
          <PayStep step={1} title="서비스 확인" text={ready ? `현재 ${GENERAL_MEMBER_LABEL}이에요. 결제가 완료되면 바로 ${PRO_MEMBER_LABEL}으로 전환돼요.` : "프로회원의 이용요금과 혜택을 확인하세요."}>
            <ul className="pay-items">
              <li className="is-selected">
                <span className="pay-mark"><Check size={14} strokeWidth={3} aria-hidden /></span>
                <span className="pay-tile"><BadgeCheck size={23} aria-hidden /></span>
                <span className="pay-item-text"><b>프로 이용요금</b><small>{PRO_MEMBER_LABEL} 가입비 · 1회 결제</small></span>
                <span className="pay-price">{formatKRW(fee)}</span>
              </li>
              {benefits.map(({ Icon, title, text }) => (
                <li key={title}>
                  <span className="pay-tile"><Icon size={20} aria-hidden /></span>
                  <span className="pay-item-text"><b>{title}</b><small>{text}</small></span>
                  <span className="pay-price text-brand-purple">포함</span>
                </li>
              ))}
            </ul>
            <p className="pay-hint">AI 숏츠 제작용 크레딧은 별도로 충전해요.</p>
          </PayStep>
        </SignupCheckout>
      </PaymentDemoArea>
      <PaymentHistory db={db} userId={user.id} />
    </div>
  );
}
