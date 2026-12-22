import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { Card, LinkButton } from "@/components/ui";
import { activeDeposit } from "@/lib/payment/methods";
import { MockCheckout } from "@/components/mock-checkout";
import { paymentProviderReady } from "@/lib/payment/provider";
import { PAYMENT_TYPE_LABELS } from "@/lib/labels";
import { IconCheckCircle } from "@/components/icons";
import { isInternalPath } from "@/lib/url";

function IconXCircle({ size = 24, className, strokeWidth = 2 }: { size?: number; className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="12" cy="12" r="10"/>
      <line x1="15" y1="9" x2="9" y2="15"/>
      <line x1="9" y1="9" x2="15" y2="15"/>
    </svg>
  );
}

export default async function CheckoutPage({
  params: paramsP,
  searchParams: searchParamsP,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ next?: string }>;
}) {
  const searchParams = await searchParamsP;
  const params = await paramsP;
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const db = getDb();
  const payment = db.payments.find((p) => p.id === params.id);
  // 외부 URL/위험 스킴 차단: 사이트 내부 경로만 허용
  const next = isInternalPath(searchParams.next) ? searchParams.next! : "/";

  if (!payment || payment.user_id !== user.id) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5">
        <Card className="text-center text-sm text-gray-500">결제 정보를 찾을 수 없습니다.</Card>
      </main>
    );
  }

  const orderName = PAYMENT_TYPE_LABELS[payment.payment_type] ?? "결제";

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-5 py-10">
      <h1 className="text-center text-2xl font-extrabold text-gray-900">{orderName} 결제</h1>

      {payment.status === "pending" && (
        <>
          {payment.payment_type === "credit_charge" && (
            <Card className="text-sm text-gray-600">
              충전 크레딧: <b className="text-gray-900">{Number((payment.metadata_json as { credit?: number }).credit ?? 0).toLocaleString()}크레딧</b>
              {Number((payment.metadata_json as { bonus?: number }).bonus ?? 0) > 0 && (
                <> + 보너스 <b className="text-brand-purple">{Number((payment.metadata_json as { bonus?: number }).bonus).toLocaleString()}크레딧</b></>
              )}
              <span className="block text-xs text-gray-400">1크레딧 = 10원 · AI 숏츠 제작 전용 · 현금 출금 불가</span>
            </Card>
          )}
          <MockCheckout key={payment.deposit?.reference ?? payment.id} deposit={activeDeposit(payment)} paymentId={payment.id} amount={payment.amount} orderName={orderName} ready={paymentProviderReady()} />
        </>
      )}

      {payment.status === "paid" && (
        <Card className="text-center">
          <IconCheckCircle size={48} className="text-green-500 mx-auto" strokeWidth={1.5} />
          <h2 className="mt-3 text-lg font-bold">결제가 완료되었습니다!</h2>
          <div className="mt-5">
            <LinkButton href={next} className="w-full">계속하기</LinkButton>
          </div>
        </Card>
      )}

      {payment.status === "cancelled" && (
        <Card className="text-center">
          <IconXCircle size={48} className="text-gray-400 mx-auto" strokeWidth={1.5} />
          <h2 className="mt-3 text-lg font-bold">결제가 취소되었습니다.</h2>
          <p className="mt-1 text-sm text-gray-500">
            {payment.payment_type === "credit_charge" && (payment.metadata_json as { cancel_reason?: string }).cancel_reason === "ai_shorts_closed"
              ? "현재 AI 숏츠 제작이 운영 중이 아니어서 크레딧 충전을 진행할 수 없습니다. 청구된 금액은 없습니다."
              : "청구된 금액은 없습니다."}
          </p>
          <div className="mt-5">
            <LinkButton href={next} className="w-full">돌아가기</LinkButton>
          </div>
        </Card>
      )}

      {payment.status === "failed" && (
        <Card className="text-center">
          <IconXCircle size={48} className="text-red-500 mx-auto" strokeWidth={1.5} />
          <h2 className="mt-3 text-lg font-bold">결제에 실패했습니다.</h2>
          <p className="mt-1 text-sm text-gray-500">다시 시도해 주세요.</p>
          <div className="mt-5">
            {/* 실패한 결제 건은 다시 승인할 수 없으므로, 새 결제를 시작할 수 있는 화면으로 보낸다 */}
            <LinkButton href={payment.payment_type === "signup_fee" ? "/payment/activate" : next} className="w-full">
              다시 시도
            </LinkButton>
          </div>
        </Card>
      )}
    </main>
  );
}
