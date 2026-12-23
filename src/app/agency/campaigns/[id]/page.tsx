import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { Badge, Card, EmptyState, LinkButton, PageHeader, StatusBadge } from "@/components/ui";
import { SubmitButton } from "@/components/form";
import { PLATFORM_LABELS, displayName, type CampaignParticipation } from "@/lib/schema";
import { CAMPAIGN_TYPE_LABELS } from "@/lib/labels";
import { formatPoint } from "@/lib/money";
import { nameOf } from "@/lib/queries";
import { safeHref } from "@/lib/url";
import { formatDate } from "@/lib/date";
import { agencyCancelCampaignAction, openDisputeAction, reviewParticipationAction } from "@/lib/actions/campaign-actions";
import { campaignProgress, consumedCampaignPoints, hasDisputed, hasDownloadedVideo, isCampaignActive, isPastDeadline, participationTypeOf } from "@/lib/campaign-workflow";
import { isDistributionUnlocked } from "@/lib/distribution";
import { kstDate, reviewDays, reviewDueMs, submissionDeadlineMs, workDueMs } from "@/lib/deadlines";
import { CampaignBrief } from "@/components/campaigns/campaign-brief";
import { AgencyParticipationChat } from "@/components/campaigns/agency-participation-chat";

const DISPUTABLE = ["video_submitted", "deploy_submitted", "video_rejected", "deploy_rejected", "completed"];
const WAITING = ["accepted", "video_rejected", "deploy_rejected"];
const REVIEWABLE = ["video_submitted", "deploy_submitted"];
const SUBMITTED = ["video_submitted", "deploy_submitted", "video_approved"];

function Review({ p, decision, label, reason, reasonRequired, confirm }: { p: CampaignParticipation; decision: "approve" | "reject"; label: string; reason?: string; reasonRequired?: boolean; confirm?: string }) {
  return (
    <form action={reviewParticipationAction}>
      <input type="hidden" name="participation_id" value={p.id} />
      <input type="hidden" name="expected_status" value={p.status} />
      <input type="hidden" name="decision" value={decision} />
      {reason && <input type="text" name="reason" required={reasonRequired} minLength={reasonRequired ? 2 : undefined} maxLength={500} aria-label={reason} placeholder={reason} />}
      <SubmitButton size="sm" variant={decision === "approve" ? "primary" : "outline"} confirmMessage={confirm}>{label}</SubmitButton>
    </form>
  );
}

export default async function AgencyCampaignDetailPage({ params: paramsP, searchParams: searchParamsP }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; tone?: string }>;
}) {
  const { id } = await paramsP;
  const { notice, tone } = await searchParamsP;
  const user = await requireRole("advertiser");
  const db = getDb();
  const campaign = db.ad_campaigns.find((c) => c.id === id && c.advertiser_id === user.id);
  if (!campaign) notFound();

  const parts = (db.campaign_participations ?? []).filter((p) => p.campaign_id === campaign.id)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const prog = campaignProgress(db, campaign);
  const active = isCampaignActive(campaign);
  const consumed = active ? consumedCampaignPoints(db, campaign) : 0;
  const refunded = db.point_transactions.filter((t) => t.campaign_id === campaign.id && t.advertiser_id === user.id && t.type === "refund").reduce((s, t) => s + t.amount, 0);
  const canCancel = (campaign.status === "admin_review" || active) && prog.completedDeploys + prog.completedVideos + prog.pendingReview === 0;
  // 배정 영상을 내려받은 회원이 있으면 이미 게시했을 수 있어 서버도 전액 취소를 받지 않는다
  const downloading = canCancel && parts.some((p) => WAITING.includes(p.status) && hasDownloadedVideo(db, p.id));
  const submitBy = submissionDeadlineMs(campaign);
  const days = reviewDays(db.settings);
  const messages = db.campaign_direct_messages ?? [];
  const favorites = (db.campaign_favorites ?? []).filter((x) => x.campaign_id === campaign.id).length;

  return (
    <div className="space-y-4">
      <Link href="/agency/campaigns" className="inline-flex min-h-11 items-center text-sm font-semibold text-[var(--muted)] hover:text-brand-purple">← 내 광고</Link>
      <PageHeader title={campaign.title}
        description={`${campaign.brand_name ? campaign.brand_name + " · " : ""}${CAMPAIGN_TYPE_LABELS[campaign.campaign_type]}`}
        action={<StatusBadge status={campaign.status} />} />

      {notice && (
        <div role={tone === "error" ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-sm font-medium ${tone === "error" ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"}`}>{notice}</div>
      )}
      {campaign.status === "admin_review" && (
        <div className="rounded-xl bg-[var(--tint)] px-4 py-3 text-sm text-[#55448b]">운영팀이 광고 내용을 확인하고 있습니다. 승인되면 회원 모집이 시작됩니다. 반려되면 포인트를 전액 돌려드려요.
          <div className="mt-2"><LinkButton href={`/agency/campaigns/${campaign.id}/edit`} variant="outline" size="sm">내용 수정</LinkButton></div>
        </div>
      )}
      {campaign.status === "rejected" && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">광고가 반려되었습니다.{campaign.admin_memo ? ` 사유: ${campaign.admin_memo}` : ""}{refunded > 0 && ` ${formatPoint(refunded)}를 돌려드렸습니다.`}</div>
      )}
      {["rejected", "completed", "cancelled", "refunded"].includes(campaign.status) && (
        <div><LinkButton href={`/agency/campaigns/new?from=${campaign.id}`} variant="outline" size="sm">수정해서 다시 등록</LinkButton></div>
      )}
      {active && isPastDeadline(campaign.end_date) && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <b>모집 마감</b> · 선발한 회원의 제출 기한과 검수가 모두 끝나면 완료된 분량만 정산되고 남은 포인트는 환불됩니다.
        </div>
      )}

      {active && !isPastDeadline(campaign.end_date) && prog.deployTarget > 0 && !isDistributionUnlocked(db, campaign) && (
        <div className="rounded-xl bg-[var(--tint)] px-4 py-3 text-sm text-[#55448b]">
          영상 제작 {prog.videoTarget}건을 모두 승인하면 배포 회원 모집이 시작됩니다.
          {campaign.end_date && ` 모집 종료일(${formatDate(campaign.end_date)}) 뒤에는 배포 회원을 모집할 수 없고 남은 포인트를 돌려드리니, 그 전에 검수를 마쳐 주세요.`}
        </div>
      )}

      <Card>
        <h2 className="mb-3 font-bold">광고 정보</h2>
        <dl className="agency-facts">
          <div><dt>차감 포인트</dt><dd className="text-brand-purple">{formatPoint(campaign.point_spent)}</dd></div>
          {refunded > 0 && <div><dt>환불 포인트</dt><dd>{formatPoint(refunded)}</dd></div>}
          {active && <div><dt>현재까지 집행</dt><dd>{formatPoint(consumed)}</dd></div>}
          {prog.deployTarget > 0 && <div><dt>배포 완료</dt><dd>{prog.completedDeploys} / {prog.deployTarget}건</dd></div>}
          {prog.videoTarget > 0 && <div><dt>영상 제작 완료</dt><dd>{prog.completedVideos} / {prog.videoTarget}건</dd></div>}
          <div><dt>찜한 회원</dt><dd>{favorites}명</dd></div>
          <div><dt>채널</dt><dd>{campaign.platforms.map((p) => PLATFORM_LABELS[p]).join(", ") || "-"}</dd></div>
          <div><dt>모집 기간</dt><dd>{campaign.start_date ? formatDate(campaign.start_date) : "승인 즉시"} ~ {campaign.end_date ? formatDate(campaign.end_date) : "-"}</dd></div>
          {submitBy !== null && <div><dt>제출 마감일</dt><dd>{formatDate(kstDate(submitBy))}</dd></div>}
        </dl>
        <details className="mt-3 text-sm">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-brand-purple">등록한 내용 전체 보기</summary>
          <CampaignBrief campaign={campaign} videos={db.campaign_videos ?? []} />
        </details>
        {campaign.admin_memo && campaign.status !== "rejected" && <p className="mt-3 text-sm text-[var(--muted)]">운영팀 메모: {campaign.admin_memo}</p>}
        {canCancel && !downloading && (
          <form action={agencyCancelCampaignAction} className="mt-4 border-t border-[var(--line)] pt-4">
            <input type="hidden" name="id" value={campaign.id} />
            <SubmitButton size="sm" variant="outline" confirmLabel="광고 취소"
              confirmMessage={`광고를 취소할까요?\n${formatPoint(campaign.point_spent)}를 전액 돌려받고, 신청한 회원의 참여는 종료됩니다.`}>
              광고 취소 (포인트 전액 환불)
            </SubmitButton>
          </form>
        )}
        {downloading && <p className="mt-4 border-t border-[var(--line)] pt-4 text-sm text-[var(--muted)]">배정 영상을 내려받아 작업 중인 회원이 있어 전액 취소할 수 없습니다. 중단해야 하면 문의하기로 운영팀에 정산을 요청해 주세요.</p>}
        {active && !canCancel && <p className="mt-4 border-t border-[var(--line)] pt-4 text-sm text-[var(--muted)]">제출되거나 완료된 작업이 있어 전액 취소할 수 없습니다. 제출 마감일이 지나고 검수가 끝나면 완료되지 않은 분량이 자동으로 환불됩니다.</p>}
      </Card>

      <Card>
        <h2 className="font-bold">참여 회원 ({parts.length}명)</h2>
        <p className="mb-3 mt-1 text-sm text-[var(--muted)]">제출된 작업은 {days}일 안에 검수해 주세요. 기한이 지나면 자동으로 승인되고 회원에게 수익이 지급됩니다.</p>
        {parts.length === 0 ? (
          <EmptyState title="아직 신청한 회원이 없습니다" description={campaign.status === "admin_review" ? "광고가 승인되면 회원이 신청할 수 있습니다." : "회원이 신청하면 알림으로 알려드려요."} />
        ) : (
          <div className="space-y-2.5">
            {parts.map((p) => {
              const video = participationTypeOf(p) === "video_production";
              const link = video ? p.video_url : p.deploy_link;
              const note = video ? p.video_note : p.deploy_note;
              const name = nameOf(db, p.creator_id);
              return (
                <div key={p.id} className="agency-person">
                  <div className="agency-person-top">
                    <b>{name}</b>
                    <Badge tone={video ? "purple" : "blue"}>{video ? "영상 제작" : `배포${p.platform ? ` · ${PLATFORM_LABELS[p.platform] ?? p.platform}` : ""}`}</Badge>
                    <StatusBadge status={p.status} />
                  </div>
                  {link && <a href={safeHref(link)} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-11 items-center break-all text-sm font-semibold text-brand-purple underline">{video ? "제출 영상 확인" : "게시물 확인"}</a>}
                  {note && <p className="text-sm text-gray-600 [overflow-wrap:anywhere]">{note}</p>}
                  {p.rejection_reason && ["video_rejected", "deploy_rejected", "disputed"].includes(p.status) && <p className="mt-1 text-sm text-red-600">{p.rejection_reason}</p>}
                  {p.status === "disputed" && <p className="mt-1 text-sm text-[var(--muted)]">운영팀이 분쟁 내용을 확인하고 있습니다.</p>}
                  {active && REVIEWABLE.includes(p.status) && <p className="mt-1 text-sm font-semibold text-amber-800">검수 기한 {formatDate(kstDate(reviewDueMs(p, days)))}</p>}
                  {active && WAITING.includes(p.status) && workDueMs(campaign, p) !== null && <p className="mt-1 text-sm text-[var(--muted)]">제출 기한 {formatDate(kstDate(workDueMs(campaign, p)!))}</p>}
                  {active && (
                    <div className="agency-review">
                      {p.status === "applied" && <>
                        <Review p={p} decision="approve" label="선발" />
                        <Review p={p} decision="reject" label="미선발" reason="사유 (선택)" />
                      </>}
                      {SUBMITTED.includes(p.status) && <>
                        <Review p={p} decision="approve" label="승인 및 수익 지급" confirm={`${name}님의 작업을 승인할까요?\n승인하면 회원에게 수익이 지급되며 되돌릴 수 없습니다.`} />
                        {p.status !== "video_approved" && <Review p={p} decision="reject" label="수정 요청" reason="수정 요청 사유" reasonRequired />}
                      </>}
                      {WAITING.includes(p.status) && (hasDownloadedVideo(db, p.id)
                        ? <span className="text-sm text-[var(--muted)]">배정 영상을 내려받아 작업 중입니다.</span>
                        : <Review p={p} decision="reject" label="선발 취소" confirm={`${name}님의 선발을 취소하고 자리를 비울까요?`} />)}
                    </div>
                  )}
                  {active && DISPUTABLE.includes(p.status) && !hasDisputed(db, p, "advertiser") && (
                    <details className="mt-2 text-sm">
                      <summary className="inline-flex min-h-11 cursor-pointer items-center text-[var(--muted)] hover:text-red-600">운영팀에 분쟁 조정 요청</summary>
                      <form action={openDisputeAction} className="mt-1 space-y-2">
                        <input type="hidden" name="participation_id" value={p.id} />
                        <textarea name="reason" required minLength={10} maxLength={2000} rows={3} aria-label="분쟁 사유" placeholder="사유를 10자 이상 입력하세요. 운영팀이 확인한 뒤 조정합니다."
                          className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm" />
                        <SubmitButton size="sm" variant="outline">분쟁 접수</SubmitButton>
                      </form>
                    </details>
                  )}
                  <AgencyParticipationChat participationId={p.id} campaignId={campaign.id} creatorId={p.creator_id} creatorName={name}
                    agencyId={user.id} agencyName={displayName(user)} initialMessages={messages.filter((m) => m.participation_id === p.id)} />
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
