import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { BookOpen, Clapperboard, Film, Instagram } from "lucide-react";
import { Card, PageHeader, StatCard, Badge, LinkButton, Table, Td, Th } from "@/components/ui";
import { PointCheckout } from "@/components/agency/point-checkout";
import { PaymentGuide } from "@/components/payment-choice";
import { OrderHistory, PaymentHistory } from "@/components/payment-history";
import { BankNumber } from "@/components/order-bank";
import { paymentProviderReady } from "@/lib/payment/provider";
import { activeDeposit, paymentMethodLabel } from "@/lib/payment/methods";
import { formatKRW, formatPoint } from "@/lib/money";
import { POINT_TX_TYPE_LABELS } from "@/lib/labels";
import { pointBalance } from "@/lib/agency";
import { formatDateTime } from "@/lib/date";

const ERRORS: Record<string, string> = {
  method: "결제 수단과 상품권 종류를 다시 선택해 주세요.",
  unavailable: "주문서가 저장되지 않았어요. 금액과 결제 수단을 다시 선택해 주세요.",
  amount: "충전 금액은 1,000원 ~ 1억원, 1,000원 단위로 입력해 주세요.",
};

function priceRange(prices: number[]) {
  const paid = prices.filter((price) => price > 0);
  const [min, max] = [Math.min(...paid), Math.max(...paid)];
  return min === max ? formatPoint(min) : `${formatPoint(min)} ~ ${formatPoint(max)}`;
}

export default async function AgencyPointsPage({ searchParams: searchParamsP }: { searchParams: Promise<{ error?: string; cancelled?: string; method?: string }> }) {
  const { error, cancelled, method } = await searchParamsP;
  const user = await requireRole("advertiser");
  const db = getDb();
  const balance = pointBalance(db, user.id);
  const ready = paymentProviderReady();
  const ledger = db.point_transactions.filter((t) => t.advertiser_id === user.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const sum = (type: string) => ledger.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0);
  const spent = Math.max(0, -(sum("spend") + sum("refund")));
  const payments = db.payments.filter((p) => p.user_id === user.id && p.payment_type === "point_charge");
  const paymentById = new Map(payments.map((p) => [p.id, p]));
  const campaignTitle = new Map(db.ad_campaigns.filter((c) => c.advertiser_id === user.id).map((c) => [c.id, c.title]));
  const unapplied = payments.filter((p) => p.status === "pending" && p.metadata_json.provider_payment_id_pending);
  const deposits = payments.flatMap((p) => {
    if (p.status !== "pending" || p.metadata_json.provider_payment_id_pending || p.method !== "virtual_account" || !p.deposit?.reference) return [];
    return [{ payment: p, deposit: p.deposit, expired: !activeDeposit(p) }];
  }).sort((a, b) => Number(a.expired) - Number(b.expired) || b.deposit.expiresAt.localeCompare(a.deposit.expiresAt));
  const checkout = (id: string) => `/payment/${encodeURIComponent(id)}?next=/agency/points`;

  const { distribution_rates: channels, video_pricing_tiers: tiers } = db.settings;
  const channelPrices = (match: (platform: string) => boolean) => channels.filter((r) => match(r.platform)).map((r) => r.advertiser_charge);
  const rates = [
    { Icon: Film, title: "숏폼 영상 제작", text: "영상 길이에 따라 달라요", prices: tiers.map((t) => t.advertiser_charge ?? 0), unit: "편" },
    { Icon: Clapperboard, title: "숏폼 배포", text: "YouTube · TikTok · Facebook", prices: channelPrices((p) => p !== "blog" && p !== "instagram"), unit: "건" },
    { Icon: Instagram, title: "Instagram 배포", text: "피드 · 릴스 게시", prices: channelPrices((p) => p === "instagram"), unit: "건" },
    { Icon: BookOpen, title: "블로그 배포", text: "사진과 키워드로 글 게시", prices: channelPrices((p) => p === "blog"), unit: "건" },
  ].filter((rate) => rate.prices.some((price) => price > 0));

  const history = ledger.length === 0
    ? <p className="pay-history-empty">아직 포인트 내역이 없습니다. 충전하거나 광고에 사용한 포인트가 여기에 표시됩니다.</p>
    : (
      <Table>
        <thead><tr><Th>구분</Th><Th>변동</Th><Th>잔액</Th><Th>내용</Th><Th>일시</Th></tr></thead>
        <tbody>
          {ledger.slice(0, 200).map((t) => {
            const payment = t.payment_id ? paymentById.get(t.payment_id) : undefined;
            const detail = payment ? paymentMethodLabel(payment) : t.memo || (t.campaign_id && campaignTitle.get(t.campaign_id));
            return (
              <tr key={t.id}>
                <Td>{POINT_TX_TYPE_LABELS[t.type] ?? t.type}</Td>
                <Td className={t.amount >= 0 ? "font-semibold text-brand-purple" : "font-semibold text-red-600"}>
                  {t.amount >= 0 ? "+" : ""}{formatPoint(t.amount)}
                </Td>
                <Td>{formatPoint(t.balance_after)}</Td>
                <Td className="max-w-[320px] whitespace-normal">{detail || "-"}</Td>
                <Td>{formatDateTime(t.created_at, { dateStyle: "medium", timeStyle: "short" })}</Td>
              </tr>
            );
          })}
        </tbody>
      </Table>
    );

  return (
    <div className="pay-page">
      <PageHeader title="포인트 충전·내역"
        description={ready ? "포인트를 충전해 광고를 등록하세요." : "광고에 사용할 포인트와 결제 수단을 선택하세요."}
        action={<div className="flex flex-wrap gap-2">
          <LinkButton href="/agency/campaigns/new" variant="secondary">광고 등록</LinkButton>
          <PaymentGuide orderOnly={!ready} />
        </div>} />

      {error && ERRORS[error] && (
        <Card className="border-red-200 bg-red-50 text-sm text-red-700"><p role="alert">{ERRORS[error]}</p></Card>
      )}

      {cancelled === "1" && payments.some((p) => p.status === "cancelled" && p.metadata_json.cancel_reason === "user_cancelled") && (
        <Card className="text-sm"><p role="status">충전 주문을 취소했습니다. 결제 수단과 금액을 다시 선택해 주세요.</p></Card>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="보유 포인트" value={formatPoint(balance)} accent="purple" />
        <StatCard label="누적 충전" value={formatPoint(sum("charge"))} accent="gray" />
        <StatCard label="광고 사용액 (환불 제외)" value={formatPoint(spent)} accent="gray" />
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
                  {expired ? <p>가상계좌 <b className="break-all">{deposit.reference}</b></p>
                    : <BankNumber reference={deposit.reference} />}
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

      <PointCheckout key={method} gift={method === "gift_certificate"} ready={ready}>
        <section className="pay-aside" aria-labelledby="point-rates">
          <h3 id="point-rates" className="pay-label">광고 유형별 차감 포인트</h3>
          <ul className="pay-items">
            {rates.map(({ Icon, title, text, prices, unit }) => (
              <li key={title}>
                <span className="pay-tile"><Icon size={20} aria-hidden /></span>
                <span className="pay-item-text"><b>{title}</b><small>{text}</small></span>
                <span className="pay-price">{priceRange(prices)} / {unit}</span>
              </li>
            ))}
          </ul>
        </section>
      </PointCheckout>
      <OrderHistory db={db} userId={user.id} purpose="point_charge" />

      <PaymentHistory db={db} userId={user.id} extra={{ label: "포인트 내역", content: history }} />
    </div>
  );
}
