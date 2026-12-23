import { requireRole } from "@/lib/auth";
import { formatDate } from "@/lib/date";
import { getDb } from "@/lib/db";
import { Card, LinkButton, PageHeader, StatCard, Table, Th, Td, EmptyState, Badge } from "@/components/ui";
import { Wallet } from "lucide-react";
import { formatKRW } from "@/lib/money";
import { walletTxStatusLabel } from "@/lib/labels";

export const dynamic = "force-dynamic";

export default async function CreatorPointsPage() {
  const user = await requireRole("creator");
  const db = getDb();

  // 지갑 잔액
  const wallet = db.wallets.find((w) => w.user_id === user.id);
  const availableBalance = wallet?.available_balance ?? 0;
  const pendingBalance = wallet?.pending_balance ?? 0;

  // 캠페인 수익 내역만 필터
  const campaignTxs = db.wallet_transactions
    .filter((t) => t.user_id === user.id && t.type === "campaign_reward")
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));

  const totalEarned = campaignTxs.reduce((sum, t) => sum + (t.status === "cancelled" ? 0 : t.amount), 0);

  // 캠페인 제목 조회용 맵
  const campaignMap: Record<string, string> = {};
  for (const c of db.ad_campaigns) {
    campaignMap[c.id] = c.title;
  }

  for (const job of [...db.campaign_participations, ...db.campaign_deliveries]) {
    campaignMap[job.id] = campaignMap[job.campaign_id];
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="캠페인 수익 내역"
        description="캠페인별 수익을 확인하고 지갑에서 출금을 신청하세요."
        action={<LinkButton href="/creator/wallet"><Wallet size={17} />수익 / 출금</LinkButton>}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="누적 캠페인 수익" value={formatKRW(totalEarned)} accent="yellow" />
        <StatCard label="지급 대기" value={formatKRW(pendingBalance)} accent="gray" />
        <StatCard label="출금 가능" value={formatKRW(availableBalance)} accent="purple" />
      </div>

      <Card>
        <h2 className="mb-3 text-base font-bold">캠페인 수익 내역</h2>
        {campaignTxs.length === 0 ? (
          <EmptyState
            title="아직 캠페인 수익이 없어요"
            description="참여한 캠페인의 작업물이 승인되면 수익이 적립돼요."
            action={<LinkButton href="/creator/campaigns">캠페인 둘러보기</LinkButton>}
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>캠페인</Th>
                <Th>금액</Th>
                <Th>상태</Th>
                <Th>적립일</Th>
              </tr>
            </thead>
            <tbody>
              {campaignTxs.map((t) => {
                const campaignTitle = t.related_id ? campaignMap[t.related_id] : null;
                return (
                  <tr key={t.id}>
                    <Td className="text-sm text-gray-700">
                      {campaignTitle ?? t.memo ?? "-"}
                    </Td>
                    <Td className="font-semibold text-brand-purple">
                      {t.amount > 0 ? "+" : ""}{formatKRW(t.amount)}
                    </Td>
                    <Td>
                      <Badge tone={walletTxStatusLabel(t.status).tone}>{walletTxStatusLabel(t.status).label}</Badge>
                    </Td>
                    <Td className="text-xs text-gray-400">
                      {formatDate(t.created_at)}
                    </Td>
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
