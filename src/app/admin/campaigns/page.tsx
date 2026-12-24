import { getDb } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { Card, PageHeader, StatusBadge, EmptyState, Badge, Input } from "@/components/ui";
import { SubmitButton } from "@/components/form";
import { formatKRW, formatPoint } from "@/lib/money";
import { creatorDeployPayout, creatorVideoPayout, nameOf } from "@/lib/queries";
import { PLATFORM_LABELS } from "@/lib/schema";
import { CAMPAIGN_TYPE_LABELS, statusLabel } from "@/lib/labels";
import {
  reviewCampaignAction,
  reviewCampaignProofAction,
  completeCampaignAction,
  adminCancelCampaignAction,
  reviewParticipationAction,
  resolveParticipationDisputeAction,
} from "@/lib/actions/campaign-actions";
import { AdminCampaignComments } from "@/components/campaigns/admin-campaign-comments";
import { AdminParticipationChat } from "@/components/campaigns/admin-participation-chat";
import { safeHref } from "@/lib/url";
import { campaignProgress, consumedCampaignPoints, isCampaignActive, isPastDeadline } from "@/lib/campaign-workflow";
import { CampaignBrief } from "@/components/campaigns/campaign-brief";
import { kstDate, reviewDays, reviewDueMs } from "@/lib/deadlines";
import { formatDate } from "@/lib/date";
import Link from "next/link";
import type { AdCampaign, Database } from "@/lib/schema";
import { activeAgencyOwner } from "@/lib/agency";

type TabKey = "review" | "active" | "closed" | "all";
const TABS: { key: TabKey; label: string }[] = [
  { key: "review", label: "검토 필요" },
  { key: "active", label: "진행 중" },
  { key: "closed", label: "종료" },
  { key: "all", label: "전체" },
];
const DISPUTE_DECISIONS = [
  { decision: "restore", label: "이전 상태 복원", confirm: "분쟁 전 상태로 되돌릴까요?\n제출과 검수를 이어서 진행합니다." },
  { decision: "complete", label: "완료·정산", confirm: "작업을 완료로 처리할까요?\n회원에게 수익이 지급되며 되돌릴 수 없습니다." },
  { decision: "cancel", label: "참여 취소", confirm: "이 참여를 취소할까요?\n회원은 수익을 받지 못하고 다시 신청할 수 없습니다." },
] as const;
const CLOSED = ["completed", "rejected", "cancelled", "refunded"];

/** 회원이 보냈고 아직 관리자가 읽지 않은 1:1 메시지 수 */
function unreadMemberMessages(db: Database, campaignId: string): number {
  return (db.campaign_direct_messages ?? []).filter((m) => m.campaign_id === campaignId && !m.read && m.from_role !== "admin").length;
}

/** 관리자 확인이 필요한 캠페인: 등록 검토 대기 또는 진행 중 검토 대기 작업·분쟁·새 메시지가 있는 캠페인 */
function needsReview(db: Database, c: AdCampaign): boolean {
  if (c.status === "admin_review") return true;
  if (!isCampaignActive(c)) return false;
  // 대행사 광고의 선발·검수·대화는 대행사가 맡는다. 관리자는 분쟁만 확인하면 된다
  if (activeAgencyOwner(db, c)) return (db.campaign_participations ?? []).some((p) => p.campaign_id === c.id && p.status === "disputed");
  return campaignProgress(db, c).pendingReview > 0 || unreadMemberMessages(db, c.id) > 0 ||
    (db.campaign_participations ?? []).some((p) => p.campaign_id === c.id && p.status === "applied");
}

/** 캠페인을 등록한 계정 이름 — 탈퇴 등으로 계정이 없으면 "(알 수 없음)" */
function ownerName(db: Database, c: AdCampaign): string {
  const owner = db.profiles.find((p) => p.id === c.advertiser_id);
  if (owner) return owner.name;
  return "(알 수 없음)";
}

export const dynamic = "force-dynamic";

export default async function AdminCampaignsPage({
  searchParams: searchParamsP,
}: {
  searchParams?: Promise<{ notice?: string; tone?: string; tab?: string; q?: string }>;
}) {
  const searchParams = await searchParamsP;
  const user = await requireRole("admin");
  const notice = searchParams?.notice;
  const noticeIsError = searchParams?.tone === "error";
  const db = getDb();
  const sorted = [...db.ad_campaigns].sort((a, b) => {
    // 등록 검토 대기를 맨 위로, 그 다음 최신순
    const ra = a.status === "admin_review" ? 0 : 1;
    const rb = b.status === "admin_review" ? 0 : 1;
    if (ra !== rb) return ra - rb;
    return a.created_at < b.created_at ? 1 : -1;
  });
  const counts: Record<TabKey, number> = {
    review: sorted.filter((c) => needsReview(db, c)).length,
    active: sorted.filter((c) => isCampaignActive(c)).length,
    closed: sorted.filter((c) => CLOSED.includes(c.status)).length,
    all: sorted.length,
  };
  const requestedTab = TABS.some((t) => t.key === searchParams?.tab) ? (searchParams?.tab as TabKey) : null;
  const tab: TabKey = requestedTab ?? (counts.review > 0 ? "review" : "active");
  const q = (searchParams?.q ?? "").trim().toLowerCase();
  const campaigns = sorted.filter((c) => {
    if (tab === "review" && !needsReview(db, c)) return false;
    if (tab === "active" && !isCampaignActive(c)) return false;
    if (tab === "closed" && !CLOSED.includes(c.status)) return false;
    if (q) {
      const hay = `${c.title} ${c.brand_name ?? ""} ${ownerName(db, c)} ${CAMPAIGN_TYPE_LABELS[c.campaign_type]} ${c.platforms.join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const tabHref = (key: TabKey) => `/admin/campaigns?tab=${key}${q ? `&q=${encodeURIComponent(searchParams?.q ?? "")}` : ""}`;

  const commentsBycampaign: Record<string, import("@/lib/schema").CampaignComment[]> = {};
  for (const c of campaigns) {
    commentsBycampaign[c.id] = (db.campaign_comments ?? []).filter((cm) => cm.campaign_id === c.id);
  }

  return (
    <div className="space-y-4">
      <PageHeader title="캠페인 관리" description="회원 신청을 확인하고 작업물을 검수하세요. 대행사가 등록한 광고는 승인해야 회원에게 공개됩니다."
        action={<Link href="/admin/campaigns/new" className="ops-add">＋ 캠페인 등록</Link>} />
      {notice && (
        <div className={`rounded-xl px-4 py-3 text-sm font-medium ${noticeIsError ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"}`}>
          {notice}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="ops-filter" aria-label="캠페인 상태">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={tabHref(t.key)}
              aria-current={tab === t.key ? "page" : undefined}
            >
              {t.label}<span>{counts[t.key]}</span>
            </Link>
          ))}
        </nav>
        <form action="/admin/campaigns" className="ops-lookup">
          <input type="hidden" name="tab" value={tab} />
          <label htmlFor="campaign-search" className="sr-only">캠페인 검색</label>
          <input id="campaign-search" name="q" defaultValue={searchParams?.q ?? ""} placeholder="제목 · 채널 · 브랜드 검색" className="min-w-0 flex-1 rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm sm:w-64" />
          <button type="submit">검색</button>
          {q && <Link href={`/admin/campaigns?tab=${tab}`}>초기화</Link>}
        </form>
      </div>
      {campaigns.length === 0 ? (
        <EmptyState title={q ? "검색 결과가 없습니다" : "해당하는 캠페인이 없습니다"} />
      ) : (
        campaigns.map((c) => {
          const apps = db.campaign_applications.filter((a) => a.campaign_id === c.id);
          const dels = db.campaign_deliveries.filter((d) => d.campaign_id === c.id);
          const initialComments = commentsBycampaign[c.id] ?? [];
          const pts = (db.campaign_participations ?? []).filter((x) => x.campaign_id === c.id);
          const agency = activeAgencyOwner(db, c);
          return (
            <Card key={c.id}>
              <div id={"job-"+c.id}/>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-gray-900">{c.title}</h3>
                    <StatusBadge status={c.status} />
                    {isCampaignActive(c) && isPastDeadline(c.end_date) && <Badge tone="yellow">모집 마감</Badge>}
                    {agency && <Badge tone="blue">대행사 · {agency.name}</Badge>}
                    {!agency && unreadMemberMessages(db, c.id) > 0 && <Badge tone="purple">새 메시지 {unreadMemberMessages(db, c.id)}</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-gray-500">
                    {c.brand_name || "애드픽업"} · {CAMPAIGN_TYPE_LABELS[c.campaign_type]}
                    {c.platforms.length > 0 && <> · {c.platforms.map((pl) => PLATFORM_LABELS[pl]).join(", ")}</>}
                    {c.distribution_count > 0 && <> · 배포 {c.distribution_count}건</>}
                    {c.platform_distributions && Object.keys(c.platform_distributions).length > 0 && (
                      <span className="ml-1 text-gray-400">
                        ({Object.entries(c.platform_distributions)
                          .filter(([, v]) => v > 0)
                          .map(([pl, v]) => `${PLATFORM_LABELS[pl as keyof typeof PLATFORM_LABELS]} ${v}건`)
                          .join(" / ")})
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex w-full items-center justify-between gap-2 sm:block sm:w-auto sm:text-right">
                  <div className="text-sm text-gray-500">{c.point_spent ? "집행 금액" : "예상 지급액"}</div>
                  <div className="text-lg font-bold text-brand-purple">{formatKRW(c.total_cost || (c.creator_rate_snapshot || c.point_spent ? 0 :
                    creatorDeployPayout(db, c.platforms, c) * c.distribution_count +
                    creatorVideoPayout(db, c.video_duration_tier, c) * (c.video_production_count ?? 0)))}</div>
                </div>
              </div>

              {c.status === "admin_review" ? (
                <div className="mt-3 space-y-3">
                  <CampaignBrief campaign={c} videos={db.campaign_videos ?? []} />
                  {isPastDeadline(c.end_date) && (
                    <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">모집 종료일이 지나 승인할 수 없습니다. 내용 수정에서 날짜를 바꾸거나, 사유를 적어 반려해 주세요.</p>
                  )}
                  <div className="grid gap-3 rounded-xl border border-gray-200 p-3 sm:grid-cols-2">
                    <form action={reviewCampaignAction} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="decision" value="publish" />
                      <Input name="admin_memo" aria-label="대행사에게 전할 메모" placeholder="대행사에게 전할 메모 (선택)" maxLength={500} />
                      <SubmitButton disabled={isPastDeadline(c.end_date)}>승인하고 모집 시작</SubmitButton>
                      <Link href={`/admin/campaigns/${c.id}/edit`} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-brand-purple underline">내용 수정</Link>
                    </form>
                    <form action={reviewCampaignAction} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="decision" value="reject" />
                      <Input name="admin_memo" aria-label="반려 사유" placeholder="반려 사유 (대행사에게 전달)" required minLength={2} maxLength={500} />
                      <SubmitButton variant="danger" confirmLabel="반려하기"
                        confirmMessage={`“${c.title}” 광고를 반려할까요?\n${c.point_spent > 0 ? `차감한 ${formatPoint(c.point_spent)}를 대행사에게 전액 환불하며, ` : ""}되돌릴 수 없습니다.`}>반려</SubmitButton>
                      {c.point_spent > 0 && <p className="text-xs text-gray-500">반려하면 {formatPoint(c.point_spent)}를 전액 환불합니다.</p>}
                    </form>
                  </div>
                </div>
              ) : (
                <details className="mt-2 text-sm">
                  <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-brand-purple">등록 내용 보기</summary>
                  <CampaignBrief campaign={c} videos={db.campaign_videos ?? []} />
                </details>
              )}
              {(isCampaignActive(c) || (CLOSED.includes(c.status) && c.advertiser_id === user.id)) && (
                <div className="flex flex-wrap gap-4 text-sm">
                  {isCampaignActive(c) && <Link href={`/admin/campaigns/${c.id}/edit`} className="inline-flex min-h-11 items-center font-semibold text-brand-purple underline">내용 수정</Link>}
                  {CLOSED.includes(c.status) && c.advertiser_id === user.id && <Link href={`/admin/campaigns/new?from=${c.id}`} className="inline-flex min-h-11 items-center font-semibold text-brand-purple underline">복사해서 새로 등록</Link>}
                </div>
              )}

              {apps.length > 0 && (
                <div className="mt-3">
                  <div className="mb-1 text-sm font-semibold text-gray-700">이전 방식 참여자 ({apps.length})</div>
                  <div className="space-y-1">
                    {apps.map((a) => (
                      <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-100 px-3 py-2 text-sm">
                        <span>{nameOf(db, a.creator_id)} <StatusBadge status={a.status} /></span>
                        {a.status === "applied" && <span className="whitespace-nowrap text-xs text-gray-400">이전 방식 · 처리 불필요</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {dels.length > 0 && (
                <div className="mt-3">
                  <div className="mb-1 text-sm font-semibold text-gray-700">이전 방식 제출 증빙 ({dels.length})</div>
                  <div className="space-y-1">
                    {dels.map((d) => (
                      <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-100 px-3 py-2 text-sm">
                        <span>
                          {nameOf(db, d.creator_id)} · {PLATFORM_LABELS[d.platform]} ·{" "}
                          <a href={safeHref(d.post_url)} target="_blank" rel="noreferrer" className="text-brand-purple underline">증빙링크</a>{" "}
                          <StatusBadge status={d.status} />
                          {d.reward_amount > 0 && <Badge tone="green">{formatKRW(d.reward_amount)}</Badge>}
                        </span>
                        {d.status === "submitted" && (
                          <div className="flex gap-1">
                            <form action={reviewCampaignProofAction}>
                              <input type="hidden" name="delivery_id" value={d.id} />
                              <input type="hidden" name="decision" value="approve" />
                              <SubmitButton size="sm">승인</SubmitButton>
                            </form>
                            <form action={reviewCampaignProofAction}>
                              <input type="hidden" name="delivery_id" value={d.id} />
                              <input type="hidden" name="decision" value="reject" />
                              <SubmitButton size="sm" variant="outline">반려</SubmitButton>
                            </form>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {pts.length > 0 && (
                <div className="mt-3 border-t border-gray-100 pt-3">
                  <div className="mb-2 text-xs font-bold text-gray-500">참여자 검토{agency && " · 선발과 검수는 대행사가 진행합니다. 필요할 때만 대신 처리하세요."}</div>
                  <div className="space-y-2">
                    {pts.map((pt) => (
                      <div key={pt.id} className="rounded-lg bg-gray-50 px-3 py-2 text-sm">
                        <div className="flex items-center justify-between flex-wrap gap-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{nameOf(db, pt.creator_id)}</span>
                            <Badge tone={pt.participation_type === "deploy" ? "blue" : "purple"}>
                              {pt.participation_type === "deploy" ? `배포${pt.platform ? ` · ${PLATFORM_LABELS[pt.platform] ?? pt.platform}` : ""}` : "영상제작"}
                            </Badge>
                            <StatusBadge status={pt.status} />
                          </div>
                          {pt.status === "applied" && (
                            <div className="flex gap-1">
                              <form action={reviewParticipationAction}>
                                <input type="hidden" name="participation_id" value={pt.id} />
                                <input type="hidden" name="expected_status" value={pt.status} />
                                <input type="hidden" name="decision" value="approve" />
                                <SubmitButton size="sm">선발 승인</SubmitButton>
                              </form>
                              <form action={reviewParticipationAction}>
                                <input type="hidden" name="participation_id" value={pt.id} />
                                <input type="hidden" name="expected_status" value={pt.status} />
                                <input type="hidden" name="decision" value="reject" />
                                <SubmitButton size="sm" variant="outline">미선발</SubmitButton>
                              </form>
                            </div>
                          )}
                          {["accepted", "video_rejected", "deploy_rejected"].includes(pt.status) && (
                            <form action={reviewParticipationAction}>
                              <input type="hidden" name="participation_id" value={pt.id} />
                              <input type="hidden" name="expected_status" value={pt.status} />
                              <input type="hidden" name="decision" value="reject" />
                              <input type="hidden" name="reason" value="관리자가 선발을 취소했습니다." />
                              <SubmitButton size="sm" variant="outline" confirmMessage="이 크리에이터의 선발을 취소하고 자리를 비울까요?">선발 취소</SubmitButton>
                            </form>
                          )}
                          {pt.status === "disputed" && (
                            <div className="w-full space-y-2 rounded-lg border border-red-200 bg-white p-3">
                              <p className="whitespace-pre-wrap text-red-700 [overflow-wrap:anywhere]">{pt.rejection_reason ?? "분쟁 사유가 없습니다."}</p>
                              <p className="text-xs text-gray-500">
                                분쟁 전 상태: {statusLabel(pt.dispute_previous_status ?? "accepted")}
                                {pt.dispute_previous_reason && ` · 수정 요청 사유: ${pt.dispute_previous_reason}`}
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {DISPUTE_DECISIONS.map(({ decision, label, confirm }) => (
                                  <form action={resolveParticipationDisputeAction} key={decision} className="flex flex-wrap gap-2">
                                    <input type="hidden" name="participation_id" value={pt.id} />
                                    <input type="hidden" name="decision" value={decision} />
                                    <input type="text" name="memo" maxLength={500} aria-label={`${label} 안내`} placeholder="회원과 대행사에 전할 내용 (선택)" />
                                    <SubmitButton size="sm" variant={decision === "complete" ? undefined : "outline"} confirmMessage={confirm}>{label}</SubmitButton>
                                  </form>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                        {pt.deploy_link && (
                          <a href={safeHref(pt.deploy_link)} target="_blank" rel="noreferrer" className="mt-1 text-xs text-brand-purple underline block">
                            배포 링크 확인
                          </a>
                        )}
                        {pt.video_url && (
                          <a href={safeHref(pt.video_url)} target="_blank" rel="noreferrer" className="mt-1 text-xs text-brand-purple underline block">
                            제출 영상 확인
                          </a>
                        )}
                        {(pt.participation_type === "video_production" ? pt.video_note : pt.deploy_note) && (
                          <p className="mt-1 whitespace-pre-wrap text-sm text-gray-600 [overflow-wrap:anywhere]">
                            회원 메모: {pt.participation_type === "video_production" ? pt.video_note : pt.deploy_note}
                          </p>
                        )}
                        {(pt.status === "deploy_submitted" || pt.status === "video_submitted") && (
                          <div className="flex flex-wrap gap-2 mt-2">
                            <form action={reviewParticipationAction}>
                              <input type="hidden" name="participation_id" value={pt.id} />
                              <input type="hidden" name="expected_status" value={pt.status} />
                              <input type="hidden" name="decision" value="approve" />
                              <SubmitButton size="sm" confirmMessage={`${nameOf(db, pt.creator_id)}님의 작업을 승인할까요?\n승인하면 회원에게 수익이 지급되며 되돌릴 수 없습니다.`}>승인 및 수익 지급</SubmitButton>
                            </form>
                            <form className="flex flex-wrap gap-2" action={reviewParticipationAction}>
                              <input type="text" name="reason" required minLength={2} maxLength={500} aria-label="수정 요청 사유" placeholder="수정 요청 사유" />
                              <input type="hidden" name="participation_id" value={pt.id} />
                              <input type="hidden" name="expected_status" value={pt.status} />
                              <input type="hidden" name="decision" value="reject" />
                              <SubmitButton size="sm" variant="outline">수정 요청</SubmitButton>
                            </form>
                            <span className="w-full text-xs text-gray-500">
                              검수 기한 {formatDate(kstDate(reviewDueMs(pt, reviewDays(db.settings))))}{agency ? " · 지나면 자동으로 승인됩니다" : ""}
                            </span>
                          </div>
                        )}
                        {pt.status === "video_approved" && (
                          <div className="mt-2">
                            <form action={reviewParticipationAction}>
                              <input type="hidden" name="participation_id" value={pt.id} />
                              <input type="hidden" name="expected_status" value={pt.status} />
                              <input type="hidden" name="decision" value="approve" />
                              <SubmitButton size="sm" confirmMessage={`${nameOf(db, pt.creator_id)}님의 작업을 승인할까요?\n승인하면 회원에게 수익이 지급되며 되돌릴 수 없습니다.`}>완료 처리 (수익 지급)</SubmitButton>
                            </form>
                          </div>
                        )}
                        {pt.rejection_reason && (pt.status === "deploy_rejected" || pt.status === "video_rejected") && (
                          <p className="mt-1 text-xs text-red-600">수정 요청 사유: {pt.rejection_reason}</p>
                        )}
                        <AdminParticipationChat
                          participationId={pt.id}
                          campaignId={c.id}
                          creatorId={pt.creator_id}
                          creatorName={nameOf(db, pt.creator_id)}
                          adminId={user.id}
                          adminName={user.name}
                          observing={!!agency}
                          initialMessages={(db.campaign_direct_messages ?? []).filter((m) => m.participation_id === pt.id)}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {c.admin_memo && (
                <p className="mt-2 text-xs text-gray-500">관리자 메모: {c.admin_memo}</p>
              )}

              {isCampaignActive(c) && (() => {
                const prog = campaignProgress(db, c);
                const consumed = consumedCampaignPoints(db, c);
                return (
                  <div className="mt-3 rounded-xl bg-gray-50 p-3 text-sm">
                    <div className="text-gray-600">
                      진행 현황 · 영상 제작 {prog.completedVideos}/{prog.videoTarget} · 배포 {prog.completedDeploys}/{prog.deployTarget}
                      {prog.pendingReview > 0 && <span className="ml-2 text-yellow-700">검토 대기 {prog.pendingReview}건</span>}
                    </div>
                    {(() => {
                      // 완료 처리 시 종료되는 진행 중 참여(선발·재제출 대기) — 보상 없이 종료되므로 확인 문구에 알린다
                      const openParts = (db.campaign_participations ?? []).filter((p) => p.campaign_id === c.id && ["applied", "accepted", "video_rejected", "deploy_rejected", "revision_requested"].includes(p.status)).length;
                      const openNote = openParts > 0 ? `\n진행 중인 참여 ${openParts}건은 보상 없이 종료됩니다.` : "";
                      return c.point_spent > 0 ? (
                    <>
                    <div className="mt-1 text-xs text-gray-500">
                      지금 완료 처리 시: 집행 {formatKRW(consumed)} · 미집행분 {formatKRW(Math.max(0, c.point_spent - consumed))} 환불{openParts > 0 ? ` · 진행 중 참여 ${openParts}건 종료` : ""}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <form action={completeCampaignAction}>
                        <input type="hidden" name="id" value={c.id} />
                        <SubmitButton size="sm" variant="secondary" confirmMessage={`캠페인을 완료 처리할까요?\n집행 ${formatKRW(consumed)} · 미집행분 ${formatKRW(Math.max(0, c.point_spent - consumed))}은 기존 결제 계정에 반환됩니다.${openNote}`}>캠페인 완료(정산) 처리</SubmitButton>
                      </form>
                      {prog.completedVideos + prog.completedDeploys === 0 && prog.pendingReview === 0 && (
                        <form action={adminCancelCampaignAction}>
                          <input type="hidden" name="id" value={c.id} />
                          <SubmitButton size="sm" variant="outline" confirmMessage="캠페인을 취소하고 사용 포인트를 전액 환불할까요?">캠페인 취소 (전액 환불)</SubmitButton>
                        </form>
                      )}
                    </div>
                    </>
                    ) : (
                      <>
                        <p className="mt-1 text-xs text-gray-500">승인된 작업의 수익은 회원 지갑에 개별 적립됩니다.</p>
                        <form action={completeCampaignAction} className="mt-2">
                          <input type="hidden" name="id" value={c.id} />
                          <SubmitButton size="sm" variant="outline" confirmMessage={`캠페인을 종료할까요?${openNote}`}>캠페인 종료</SubmitButton>
                        </form>
                      </>
                    );
                    })()}
                  </div>
                );
              })()}

              {initialComments.length > 0 && (
                <div className="mt-4 border-t border-gray-100 pt-4">
                  <AdminCampaignComments comments={initialComments} />
                </div>
              )}
            </Card>
          );
        })
      )}
    </div>
  );
}
