import Link from "next/link";
import { getDb } from "@/lib/db";
import { PageHeader, Table, Th, Td, EmptyState, Badge, StatCard } from "@/components/ui";
import { formatPoint } from "@/lib/money";
import { POINT_TX_TYPE_LABELS } from "@/lib/labels";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/date";
import { isAgency } from "@/lib/agency";
import { displayName } from "@/lib/schema";

const TYPES = [["", "전체"], ["charge", "충전"], ["spend", "사용"], ["refund", "환불"], ["adjustment", "조정"]] as const;

export default async function AdminPointsPage({ searchParams: searchParamsP }: { searchParams: Promise<{ type?: string }> }) {
  const { type = "" } = await searchParamsP;
  await requireAdmin();
  const db = getDb();
  const agencies = db.profiles.filter(isAgency);
  const balances = db.point_wallets.filter((w) => agencies.some((a) => a.id === w.advertiser_id));
  const all = [...db.point_transactions].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const total = (t: string) => all.filter((x) => x.type === t).reduce((s, x) => s + x.amount, 0);
  const rows = all.filter((t) => !type || t.type === type).slice(0, 300);
  const profile = new Map(db.profiles.map((p) => [p.id, p]));
  return (
    <div className="space-y-5">
      <PageHeader title="대행사 포인트" description="대행사가 충전하고 광고 등록에 쓴 포인트 내역입니다. 1P는 1원이며, 조정은 대행사 상세 화면에서 합니다." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label={`대행사 보유 포인트 (${agencies.length}곳)`} value={formatPoint(balances.reduce((s, w) => s + w.point_balance, 0))} accent="purple" />
        <StatCard label="누적 충전" value={formatPoint(total("charge"))} accent="gray" />
        <StatCard label="광고에 쓴 포인트 (환불 제외)" value={formatPoint(Math.max(0, -(total("spend") + total("refund"))))} accent="gray" />
      </div>
      <nav className="ops-filter" aria-label="포인트 내역 구분">
        {TYPES.map(([value, label]) => (
          <Link key={value} href={value ? `/admin/points?type=${value}` : "/admin/points"} aria-current={type === value ? "page" : undefined}>{label}</Link>
        ))}
      </nav>
      {rows.length === 0 ? <EmptyState title="포인트 내역이 없습니다" /> : (
        <Table>
          <thead>
            <tr><Th>대행사</Th><Th>구분</Th><Th>변동</Th><Th>잔액</Th><Th>내용</Th><Th>일시</Th></tr>
          </thead>
          <tbody>
            {rows.map((t) => {
              const owner = profile.get(t.advertiser_id);
              return (
                <tr key={t.id}>
                  <Td label="대행사">
                    {owner && isAgency(owner)
                      ? <Link href={`/admin/members/${owner.id}`} className="font-semibold hover:text-brand-purple hover:underline">{displayName(owner)}</Link>
                      : owner?.name ?? "(알 수 없음)"}
                  </Td>
                  <Td label="구분"><Badge tone={t.amount >= 0 ? "green" : "yellow"}>{POINT_TX_TYPE_LABELS[t.type] ?? t.type}</Badge></Td>
                  <Td label="변동" className={t.amount >= 0 ? "font-semibold text-green-600" : "font-semibold text-red-500"}>{t.amount >= 0 ? "+" : ""}{formatPoint(t.amount)}</Td>
                  <Td label="잔액">{formatPoint(t.balance_after)}</Td>
                  <Td label="내용" className="whitespace-normal text-gray-500">{t.memo ?? "-"}</Td>
                  <Td label="일시" className="text-xs text-gray-400">{formatDateTime(t.created_at)}</Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </div>
  );
}
