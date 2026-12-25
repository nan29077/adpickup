// 크리에이터 크레딧 내역
import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { Card, PageHeader, StatCard, Table, Th, Td, Badge, LinkButton } from "@/components/ui";
import { CreditCheckout } from "@/components/credit-checkout";
import { PaymentGuide } from "@/components/payment-choice";
import { OrderHistory, PaymentHistory } from "@/components/payment-history";
import { BankNumber } from "@/components/order-bank";
import { paymentProviderReady } from "@/lib/payment/provider";
import { activeDeposit, paymentMethodLabel } from "@/lib/payment/methods";
import { formatKRW } from "@/lib/money";
import { CREDIT_TX_LABELS, CREDIT_WON, formatCredit, creditBalance } from "@/lib/credit";
import { creditChargeAllowed, getAiShortsSettings } from "@/lib/ai/settings";
import { formatDateTime } from "@/lib/date";

export const dynamic = "force-dynamic";

export default async function CreatorCreditPage({ searchParams: searchParamsP }: { searchParams: Promise<{ error?: string; method?: string; cancelled?: string }> }) {
  const searchParams = await searchParamsP;
  const user = await requireRole("creator");
  const db = getDb();
  const charge = creditChargeAllowed(db, user);
  const ready = charge.ok && paymentProviderReady();
  const chargeReason = charge.reason || "지금은 크레딧을 충전할 수 없습니다.";
  const settings = getAiShortsSettings(db);
  const bal = creditBalance(db, user.id);
  const payments = db.payments.filter(p => p.user_id === user.id && p.payment_type === "credit_charge");
  const paymentById = new Map(payments.map(p => [p.id, p]));
  const uncredited = payments.filter(p => p.status === "pending" && p.metadata_json.provider_payment_id_pending);
  const deposits = payments.flatMap(p => {
    if (p.status !== "pending" || p.metadata_json.provider_payment_id_pending || p.method !== "virtual_account" || !p.deposit?.reference) return [];
    return [{ payment: p, deposit: p.deposit, expired: !activeDeposit(p) }];
  }).sort((a, b) => Number(a.expired) - Number(b.expired) || b.deposit.expiresAt.localeCompare(a.deposit.expiresAt));
  const txs = (db.credit_transactions ?? [])
    .filter((t) => t.user_id === user.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 100);

  const ledger = txs.length === 0
    ? <p className="pay-history-empty">아직 크레딧 내역이 없습니다.</p>
    : (
      <Table>
        <thead>
          <tr><Th>구분</Th><Th>변동</Th><Th>사용 가능 잔액</Th><Th>내용</Th><Th>일시</Th></tr>
        </thead>
        <tbody>
          {txs.map((t) => {
            const delta = t.paid_delta + t.bonus_delta;
            const payment = t.payment_id && (t.type === "charge" || t.type === "charge_bonus")
              ? paymentById.get(t.payment_id) : undefined;
            // 사용(spend) 행의 변동값은 "예약 중 돌려받은 몫"이라 양수지만, 사용자에게는 차감으로 보여야 한다
            const isSpend = t.type === "spend";
            const tone = isSpend ? "text-red-500" : t.type === "hold" ? "text-gray-600" : delta > 0 ? "text-green-600" : delta < 0 ? "text-red-500" : "text-gray-600";
            return (
              <tr key={t.id}>
                <Td><Badge tone={isSpend ? "red" : t.type === "hold" ? "yellow" : t.type === "revoke" ? "red" : t.type === "release" ? "gray" : "green"}>{CREDIT_TX_LABELS[t.type]}</Badge></Td>
                <Td className={tone}>
                  {isSpend ? `-${formatCredit(t.charged)} 사용` : `${delta > 0 ? "+" : ""}${formatCredit(delta)}`}
                </Td>
                <Td>{formatCredit(t.paid_after + t.bonus_after)}</Td>
                <Td className="max-w-[260px] whitespace-normal text-[var(--muted)]">
                  {t.memo ?? "-"}
                  {payment?.method && <span className="mt-1 block text-[13px]">
                    {paymentMethodLabel(payment)}
                  </span>}
                </Td>
                <Td className="text-xs text-gray-400">{formatDateTime(t.created_at)}</Td>
              </tr>
            );
          })}
        </tbody>
      </Table>
    );

  return (
    <div className="pay-page">
      <PageHeader
        title="크레딧 충전·내역"
        description={ready ? `AI 숏츠 제작에 사용할 크레딧을 충전하세요. 1크레딧은 ${CREDIT_WON}원이에요.` : `AI 숏츠 제작용 크레딧의 충전 금액을 선택하세요. 1크레딧은 ${CREDIT_WON}원이에요.`}
        action={<div className="flex flex-wrap gap-2">
          {charge.ok && <LinkButton href="/creator/ai-shorts" variant="secondary">AI 숏츠 만들기</LinkButton>}
          <PaymentGuide orderOnly={!ready} />
        </div>}
      />

      {searchParams.error === "closed" && !charge.ok && (
        <Card className="border-red-200 bg-red-50 text-sm text-red-700"><p role="alert">{chargeReason}</p></Card>
      )}
      {(searchParams.error === "method" || searchParams.error === "unavailable") && (
        <Card className="border-red-200 bg-red-50 text-sm text-red-700">
          <p role="alert">{searchParams.error === "method" ? "결제 수단과 상품권 종류를 다시 선택해 주세요." : "주문서가 저장되지 않았어요. 금액과 결제 수단을 다시 선택해 주세요."}</p>
        </Card>
      )}
      {searchParams.error === "amount" && (
        <Card className="border-red-200 bg-red-50 text-sm text-red-700">충전 금액은 1,000원 ~ 1,000,000원, 100원 단위로 입력해 주세요.</Card>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="사용 가능 크레딧" value={formatCredit(bal.available)} accent="purple" />
        <StatCard label="제작 중 예약" value={formatCredit(bal.held)} accent="yellow" />
        <StatCard label="사용 가능 중 보너스" value={formatCredit(bal.bonus)} accent="gray" />
      </div>

      {uncredited.map(payment => (
        <Card key={payment.id} className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold">크레딧 반영 대기 · {formatKRW(payment.amount)}</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">{paymentMethodLabel(payment)} 승인이 완료되었습니다. 다시 결제하지 마세요.</p>
          </div>
          <LinkButton href={`/payment/${encodeURIComponent(payment.id)}?next=/creator/credit`}>승인 내역 확인</LinkButton>
        </Card>
      ))}

      {deposits.length > 0 && (
        <Card>
          <h2 className="text-lg font-bold">가상계좌 입금 내역</h2>
          <ul className="mt-3 divide-y divide-[var(--line)]">
            {deposits.map(({ payment, deposit, expired }) => (
              <li key={payment.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={expired ? "gray" : "purple"}>{expired ? "기한 만료" : "입금 대기"}</Badge>
                    <strong className="text-base">{formatKRW(payment.amount)}</strong>
                  </div>
                  {expired ? <p>가상계좌 <b className="break-all">{deposit.reference}</b></p>
                    : <BankNumber reference={deposit.reference} />}
                  <p className="text-[13px] text-[var(--muted)]">
                    입금 기한 <time dateTime={deposit.expiresAt}>{formatDateTime(deposit.expiresAt)}</time> (한국 시간)
                  </p>
                </div>
                <LinkButton href={`/payment/${encodeURIComponent(payment.id)}?next=/creator/credit`}
                  variant={expired ? "outline" : "secondary"} className="shrink-0">
                  {expired ? "결제 수단 다시 선택" : "가상계좌 확인"}
                </LinkButton>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {searchParams.cancelled === "1" && payments.some(p => p.status === "cancelled" && p.metadata_json.cancel_reason === "user_cancelled") &&
        <p role="status" className="text-sm font-semibold text-brand-purple">이전 주문을 취소했어요. 충전 금액과 결제 수단을 다시 선택해 주세요.</p>}
      <CreditCheckout key={searchParams.method} giftSelected={searchParams.method === "gift_certificate"} products={settings.charge_products} wonPerCredit={CREDIT_WON}
        ready={ready} blockedReason={charge.ok ? undefined : chargeReason} />
      <OrderHistory db={db} userId={user.id} purpose="credit_charge" />

      <PaymentHistory db={db} userId={user.id} extra={{ label: "크레딧 내역", content: ledger }} />
    </div>
  );
}
