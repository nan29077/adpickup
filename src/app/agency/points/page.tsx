import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { Card, PageHeader, StatCard, Table, Th, Td, EmptyState, Badge, LinkButton } from "@/components/ui";
import { PointCheckout } from "@/components/agency/point-checkout";
import { paymentProviderReady } from "@/lib/payment/provider";
import { activeDeposit, paymentMethodLabel } from "@/lib/payment/methods";
import { formatKRW, formatPoint } from "@/lib/money";
import { POINT_TX_TYPE_LABELS } from "@/lib/labels";
import { pointBalance } from "@/lib/agency";
import { formatDateTime } from "@/lib/date";

const ERRORS: Record<string, string> = {
  method: "결제 수단과 상품권 종류를 다시 선택해 주세요.",
  unavailable: "온라인 결제를 준비 중입니다.",
  amount: "충전 금액은 1,000원 ~ 1억원, 1,000원 단위로 입력해 주세요.",
};

export default async function AgencyPointsPage({ searchParams: searchParamsP }: { searchParams: Promise<{ error?: string; cancelled?: string; method?: string }> }) {
  const { error, cancelled, method } = await searchParamsP;
  const user = await requireRole("advertiser");
  const db = getDb();
  const balance = pointBalance(db, user.id);
  const ledger = db.point_transactions.filter((t) => t.advertiser_id === user.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const sum = (type: string) => ledger.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0);
  const payments = db.payments.filter((p) => p.user_id === user.id && p.payment_type === "point_charge");
  const paymentById = new Map(payments.map((p) => [p.id, p]));
  const campaignTitle = new Map(db.ad_campaigns.filter((c) => c.advertiser_id === user.id).map((c) => [c.id, c.title]));
  const unapplied = payments.filter((p) => p.status === "pending" && p.metadata_json.provider_payment_id_pending);
  const deposits = payments.flatMap((p) => {
    if (p.status !== "pending" || p.metadata_json.provider_payment_id_pending || p.method !== "virtual_account" || !p.deposit?.reference) return [];
    return [{ payment: p, deposit: p.deposit, expired: !activeDeposit(p) }];
  }).sort((a, b) => Number(a.expired) - Number(b.expired) || b.deposit.expiresAt.localeCompare(a.deposit.expiresAt));
  const checkout = (id: string) => `/payment/${encodeURIComponent(id)}?next=/agency/points`;

  return (
    <div className="space-y-6">
      <PageHeader title="포인트 충전·내역" description="포인트를 충전해 두면 광고를 등록할 때 차감됩니다. 1P는 1원이에요."
        action={<LinkButton href="/agency/campaigns/new" variant="outline" size="sm">광고 등록</LinkButton>} />

      {error && ERRORS[error] && (
        <Card className="border-red-200 bg-red-50 text-sm text-red-700"><p role="alert">{ERRORS[error]}</p></Card>
      )}

      {cancelled === "1" && payments.some((p) => p.status === "cancelled" && p.metadata_json.cancel_reason === "user_cancelled") && (
        <Card className="text-sm"><p role="status">충전 주문을 취소했습니다. 결제 수단과 금액을 다시 선택해 주세요.</p></Card>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="보유 포인트" value={formatPoint(balance)} accent="purple" />
        <StatCard label="누적 충전" value={formatPoint(sum("charge"))} accent="gray" />
        <StatCard label="광고에 쓴 포인트 (환불 제외)" value={formatPoint(Math.max(0, -(sum("spend") + sum("refund"))))} accent="gray" />
      </div>

      {unapplied.map((payment) => (
        <Card key={payment.id} className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold">포인트 반영 대기 · {formatKRW(payment.amount)}</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">{paymentMethodLabel(payment)} 승인이 완료되었습니다. 다시 결제하지 마세요.</p>
          </div>
          <LinkButton href={checkout(payment.id)}>승인 내역 확인</LinkButton>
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
                  <p>{payment.provider === "mock" ? "모의 계좌" : "가상계좌"} <b className="break-all">{deposit.reference}</b></p>
                  <p className="text-[13px] text-[var(--muted)]">
                    입금 기한 <time dateTime={deposit.expiresAt}>{formatDateTime(deposit.expiresAt)}</time> (한국 시간)
                  </p>
                </div>
                <LinkButton href={checkout(payment.id)} variant={expired ? "outline" : "secondary"} className="shrink-0">
                  {expired ? "결제 수단 다시 선택" : "가상계좌 확인"}
                </LinkButton>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card><PointCheckout key={method} gift={method === "gift_certificate"} ready={paymentProviderReady()} /></Card>

      <Card>
        <h2 className="mb-3 text-base font-bold">포인트 내역</h2>
        {ledger.length === 0 ? (
          <EmptyState title="아직 포인트 내역이 없습니다" description="충전하거나 광고에 사용한 포인트가 여기에 표시됩니다." />
        ) : (
          <Table>
            <thead>
              <tr><Th>구분</Th><Th>변동</Th><Th>잔액</Th><Th>내용</Th><Th>일시</Th></tr>
            </thead>
            <tbody>
              {ledger.slice(0, 200).map((t) => {
                const payment = t.payment_id ? paymentById.get(t.payment_id) : undefined;
                return (
                  <tr key={t.id}>
                    <Td label="구분"><Badge tone={t.amount >= 0 ? "green" : "yellow"}>{POINT_TX_TYPE_LABELS[t.type] ?? t.type}</Badge></Td>
                    <Td label="변동" className={t.amount >= 0 ? "font-semibold text-green-600" : "font-semibold text-red-500"}>
                      {t.amount >= 0 ? "+" : ""}{formatPoint(t.amount)}
                    </Td>
                    <Td label="잔액">{formatPoint(t.balance_after)}</Td>
                    <Td label="내용" className="whitespace-normal text-gray-500">
                      {payment ? `${paymentMethodLabel(payment)}${payment.provider === "mock" ? " · 모의 결제" : ""}` : t.memo ?? (t.campaign_id && campaignTitle.get(t.campaign_id)) ?? "-"}
                    </Td>
                    <Td label="일시" className="text-xs text-gray-400">{formatDateTime(t.created_at)}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
