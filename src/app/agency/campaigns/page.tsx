import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { Badge, Card, EmptyState, LinkButton, PageHeader, StatusBadge } from "@/components/ui";
import { formatPoint } from "@/lib/money";
import { formatDate } from "@/lib/date";
import { PLATFORM_LABELS } from "@/lib/schema";
import { CAMPAIGN_TYPE_LABELS } from "@/lib/labels";
import { kstDate, submissionDeadlineMs } from "@/lib/deadlines";
import { campaignProgress, isCampaignActive, isPastDeadline } from "@/lib/campaign-workflow";

/** 다시 등록할 수 있게 내용을 복사해 주는 상태 */
const REUSABLE = ["rejected", "completed", "cancelled", "refunded"];

export default async function AgencyCampaignsPage({ searchParams: searchParamsP }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParamsP;
  const user = await requireRole("advertiser");
  const db = getDb();
  const ads = db.ad_campaigns.filter((c) => c.advertiser_id === user.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  return (
    <div className="space-y-4">
      <PageHeader title="내 광고" description="등록한 광고의 승인 상태와 회원 참여 현황을 확인하세요."
        action={<LinkButton href="/agency/campaigns/new">광고 등록</LinkButton>} />
      {notice && <div role="status" className="rounded-xl bg-green-50 px-4 py-3 text-sm font-medium text-green-700">{notice}</div>}
      {ads.length === 0 ? (
        <EmptyState title="등록한 광고가 없습니다" description="포인트를 충전한 뒤 첫 광고를 등록해 보세요."
          action={<LinkButton href="/agency/campaigns/new">광고 등록</LinkButton>} />
      ) : ads.map((c) => {
        const parts = (db.campaign_participations ?? []).filter((p) => p.campaign_id === c.id);
        const prog = campaignProgress(db, c);
        const applied = parts.filter((p) => p.status === "applied").length;
        const unread = (db.campaign_direct_messages ?? []).filter((m) => m.campaign_id === c.id && !m.read && m.from_role === "creator").length;
        const refunded = db.point_transactions.filter((t) => t.campaign_id === c.id && t.advertiser_id === user.id && t.type === "refund").reduce((s, t) => s + t.amount, 0);
        return (
          <Card key={c.id} className="agency-ad">
            <div className="agency-ad-head">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2><Link href={`/agency/campaigns/${c.id}`} className="hover:text-brand-purple">{c.title}</Link></h2>
                  <StatusBadge status={c.status} />
                  {isCampaignActive(c) && isPastDeadline(c.end_date) && <Badge tone="yellow">모집 마감</Badge>}
                  {isCampaignActive(c) && applied > 0 && <Badge tone="blue">선발 대기 {applied}</Badge>}
                  {isCampaignActive(c) && prog.pendingReview > 0 && <Badge tone="purple">검수 대기 {prog.pendingReview}</Badge>}
                  {unread > 0 && <Badge tone="purple">새 메시지 {unread}</Badge>}
                </div>
                <p>
                  {c.brand_name ? `${c.brand_name} · ` : ""}{CAMPAIGN_TYPE_LABELS[c.campaign_type]}
                  {c.platforms.length > 0 && ` · ${c.platforms.map((p) => PLATFORM_LABELS[p]).join(", ")}`}
                  {c.end_date && ` · 모집 ~${formatDate(c.end_date)} · 제출 ~${formatDate(kstDate(submissionDeadlineMs(c)!))}`}
                </p>
              </div>
              <div className="agency-ad-cost">
                <strong>{formatPoint(c.point_spent)}</strong>
                <small>{refunded > 0 ? `환불 ${formatPoint(refunded)}` : "차감 포인트"}</small>
              </div>
            </div>
            <dl className="agency-facts">
              {prog.deployTarget > 0 && <div><dt>배포 완료</dt><dd>{prog.completedDeploys} / {prog.deployTarget}건</dd></div>}
              {prog.videoTarget > 0 && <div><dt>영상 제작 완료</dt><dd>{prog.completedVideos} / {prog.videoTarget}건</dd></div>}
              <div><dt>참여 회원</dt><dd>{parts.filter((p) => !["cancelled", "application_rejected"].includes(p.status)).length}명</dd></div>
              <div><dt>등록일</dt><dd>{formatDate(c.created_at)}</dd></div>
            </dl>
            {c.status === "admin_review" && <p className="text-sm text-[var(--muted)]">운영팀이 내용을 확인하고 있습니다. 승인되면 회원 모집이 시작되고 알림으로 알려드려요.</p>}
            {c.status === "rejected" && c.admin_memo && <p className="text-sm text-red-600">반려 사유: {c.admin_memo}</p>}
            <div className="flex flex-wrap gap-2">
              <LinkButton href={`/agency/campaigns/${c.id}`} variant="outline" size="sm">{c.status === "admin_review" || c.status === "rejected" ? "자세히 보기" : "참여 현황 보기"}</LinkButton>
              {c.status === "admin_review" && <LinkButton href={`/agency/campaigns/${c.id}/edit`} variant="outline" size="sm">내용 수정</LinkButton>}
              {REUSABLE.includes(c.status) && <LinkButton href={`/agency/campaigns/new?from=${c.id}`} variant="outline" size="sm">수정해서 다시 등록</LinkButton>}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
