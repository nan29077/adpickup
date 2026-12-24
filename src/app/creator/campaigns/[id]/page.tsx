import { requireRole } from "@/lib/auth";
import Image from "next/image";
import { campaignCover } from "@/lib/public-campaigns";
import { getDb } from "@/lib/db";
import { notFound, redirect } from "next/navigation";
import { Card, PageHeader, StatusBadge, Badge } from "@/components/ui";
import { SubmitButton } from "@/components/form";
import { PLATFORM_LABELS, type CampaignParticipation } from "@/lib/schema";
import { CAMPAIGN_TYPE_LABELS } from "@/lib/labels";
import { formatKRW } from "@/lib/money";
import { creatorDeployPayout, creatorVideoPayout } from "@/lib/queries";
import {
  joinParticipationAction as _joinParticipationAction,
  submitParticipationWorkAction as _submitParticipationWorkAction,
} from "@/lib/actions/campaign-actions";
import { safeHref } from "@/lib/url";
import { kpiLabel } from "@/lib/kpi";
import { canCreatorViewCampaign, isBeforeStart, isCampaignActive, isPastDeadline } from "@/lib/campaign-workflow";
import { formatDate } from "@/lib/date";
import { kstDate, submissionDeadlineMs, workDueMs } from "@/lib/deadlines";
import { ProOnlyNotice } from "@/components/membership/pro-only-notice";
import { isProMember } from "@/lib/membership";
import { blocksReapply, cancelledByReviewer } from "@/lib/participation-rules";
import { participationCapacity, platformTargets } from "@/lib/campaign-eligibility";
import { deployOptions } from "@/lib/deploy-options";
import { isDistributionUnlocked } from "@/lib/distribution";

// 서버 액션 결과(성공/실패 메시지)를 화면 상단에 보여주기 위해 쿼리로 전달한다.
async function joinParticipationAction(fd: FormData): Promise<void> {
  "use server";
  const result = await _joinParticipationAction(fd);
  const id = String(fd.get("campaign_id") || "");
  redirect(`/creator/campaigns/${id}?${new URLSearchParams({ notice: result.message ?? "", tone: result.ok ? "ok" : "error" })}`);
}
async function submitParticipationWorkAction(fd: FormData): Promise<void> {
  "use server";
  const result = await _submitParticipationWorkAction(fd);
  const id = String(fd.get("campaign_id") || "");
  redirect(`/creator/campaigns/${id}?${new URLSearchParams({ notice: result.message ?? "", tone: result.ok ? "ok" : "error" })}`);
}

export const dynamic = "force-dynamic";

export default async function CreatorCampaignDetailPage({
  params: paramsP,
  searchParams: searchParamsP,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ notice?: string; tone?: string }>;
}) {
  const searchParams = await searchParamsP;
  const params = await paramsP;
  const user = await requireRole("creator");
  const db = getDb();
  const pro = isProMember(db, user);

  const campaign = db.ad_campaigns.find((c) => c.id === params.id);
  // 승인 전(검토중)·반려·취소 캠페인은 참여 이력이 없는 크리에이터에게 노출하지 않는다
  if (!campaign || !canCreatorViewCampaign(db, user.id, campaign)) notFound();
  const notice = searchParams?.notice;
  const noticeIsError = searchParams?.tone === "error";

  const myApplication = db.campaign_applications.find(
    (a) => a.campaign_id === campaign.id && a.creator_id === user.id
  );
  const myDeliveries = db.campaign_deliveries.filter(
    (d) => d.campaign_id === campaign.id && d.creator_id === user.id
  );
  const allMyPts = (db.campaign_participations ?? []).filter(
    (x) => x.campaign_id === campaign.id && x.creator_id === user.id
  );
  const myDeployPt = allMyPts.find((x) => x.participation_type === "deploy" || x.participation_type == null);
  const myVideoPt = allMyPts.find((x) => x.participation_type === "video_production");


  const followerLabels: Record<string, string> = {
    none: "상관없음", "10k": "1만+", "50k": "5만+", "100k": "10만+", "500k": "50만+", "1m": "100만+",
  };
  const genderLabels: Record<string, string> = { all: "전체", female: "여성", male: "남성" };
  const ageLabels: Record<string, string> = { all: "전체", teens: "10대", "20s": "20대", "30s": "30대", "40plus": "40대+" };

  let kpiGoals: string[] = [];
  try { if (campaign.kpi_goals) kpiGoals = JSON.parse(campaign.kpi_goals); } catch { /* ignore */ }

  const opensOn = isBeforeStart(campaign.start_date) ? formatDate(campaign.start_date!) : null;
  // 모집이 끝나면 신청 버튼을 숨기고, 제출은 회원별 기한까지 받는다
  const closed = isPastDeadline(campaign.end_date);
  const submitBy = submissionDeadlineMs(campaign);
  // 서버가 받지 않는 신청은 버튼 대신 이유를 보여 준다
  const options = deployOptions(db, user.id, campaign);
  const hasChannel = db.social_accounts.some((a) => a.creator_id === user.id && a.verified_status === "verified" && campaign.platforms.includes(a.platform));
  const deployBlock = !isDistributionUnlocked(db, campaign) ? "영상 제작이 모두 승인되면 배포 회원을 모집합니다. 찜해 두면 알려드려요."
    : participationCapacity(db, campaign, "deploy").full || (hasChannel && campaign.platforms.length > 0 && options.length === 0) ? "배포 모집 인원이 모두 찼습니다."
    : null;
  const videoBlock = participationCapacity(db, campaign, "video_production").full ? "영상 제작 모집 인원이 모두 찼습니다." : null;
  const canApply = (p: CampaignParticipation | undefined) => pro && !opensOn && !closed && (!p || !blocksReapply(p));
  const workOver = (p: CampaignParticipation) => {
    const due = workDueMs(campaign, p);
    return due !== null && isPastDeadline(new Date(due).toISOString());
  };
  const dueNotice = (p: CampaignParticipation | undefined) => {
    const due = p && ["accepted", "video_rejected", "deploy_rejected"].includes(p.status) ? workDueMs(campaign, p) : null;
    if (!p || due === null) return null;
    const date = formatDate(kstDate(due));
    return workOver(p)
      ? <p role="alert" className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">제출 기한({date})이 지나 더 이상 제출할 수 없습니다.</p>
      : <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">{date} 밤 12시까지 제출해 주세요.</p>;
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={campaign.title}
        description={`${CAMPAIGN_TYPE_LABELS[campaign.campaign_type]} · ${campaign.platforms.map((pl) => PLATFORM_LABELS[pl]).join(", ")}`}
      />
      {!pro && (
        <ProOnlyNotice feature="캠페인 참여" signupFee={db.settings.fees.creator.signup_fee_amount} compact />
      )}
      {notice && (
        <div className={`rounded-xl px-4 py-3 text-sm font-medium ${noticeIsError ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"}`}>
          {notice}
        </div>
      )}

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <Image
            src={campaignCover(campaign.cover_key, (campaign.video_production_count ?? 0) > 0)}
            alt="" width={96} height={116} unoptimized
            className="h-24 w-20 rounded-xl object-cover sm:h-28 sm:w-24"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2 [&>span]:whitespace-normal">
              <StatusBadge status={campaign.status} />
              {campaign.brand_name && <Badge tone="blue">{campaign.brand_name}</Badge>}
              {campaign.industry && <Badge tone="gray">{campaign.industry}</Badge>}
            </div>
            {campaign.description && <p className="text-sm text-gray-600 mt-2">{campaign.description}</p>}
          </div>
          <div className="flex w-full items-center gap-2 rounded-xl bg-violet-50 px-3 py-2 sm:block sm:w-auto sm:text-right">
            <div className="text-xs text-gray-400">예상 보상</div>
            <div className="font-bold text-brand-purple">
              {(campaign.video_production_count ?? 0) > 0 && <p>영상 제작 {formatKRW(creatorVideoPayout(db, campaign.video_duration_tier, campaign))}</p>}
              {campaign.distribution_count > 0 && <p>배포 {formatKRW(myDeployPt?.platform && platformTargets(campaign)
                ? creatorDeployPayout(db, [myDeployPt.platform], campaign)
                : creatorDeployPayout(db, campaign.platforms, campaign))}</p>}
            </div>
            <div className="text-xs text-gray-400">/ 건</div>
          </div>
        </div>
        <div className="mt-4 grid gap-3 border-t border-gray-100 pt-4 sm:grid-cols-2 text-sm">
          <div><span className="text-gray-500">캠페인 유형</span><div className="font-medium">{CAMPAIGN_TYPE_LABELS[campaign.campaign_type]}</div></div>
          {campaign.platforms.length > 0 && <div><span className="text-gray-500">플랫폼</span><div className="font-medium">{campaign.platforms.map((pl) => PLATFORM_LABELS[pl]).join(", ")}</div></div>}
          {campaign.distribution_count > 0 && <div><span className="text-gray-500">배포 건수</span><div className="font-medium">{campaign.distribution_count}건</div></div>}
          {campaign.start_date && <div><span className="text-gray-500">모집 시작일</span><div className="font-medium">{formatDate(campaign.start_date)}</div></div>}
          {campaign.end_date && <div><span className="text-gray-500">모집 종료일</span><div className="font-medium">{formatDate(campaign.end_date)}</div></div>}
          {submitBy !== null && <div><span className="text-gray-500">제출 마감일</span><div className="font-medium">{formatDate(kstDate(submitBy))}</div></div>}
          {campaign.target_keywords && <div><span className="text-gray-500">타겟 키워드</span><div className="font-medium">{campaign.target_keywords}</div></div>}
        </div>
      </Card>

      {(campaign.creator_min_followers || campaign.creator_gender || campaign.creator_age_group || campaign.creator_requirements) && (
        <Card>
          <div className="font-semibold text-gray-800 mb-3">크리에이터 자격 요건</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-sm">
            {campaign.creator_min_followers && <div><span className="text-gray-500">최소 팔로워</span><div className="font-medium">{followerLabels[campaign.creator_min_followers] ?? campaign.creator_min_followers}</div></div>}
            {campaign.creator_gender && <div><span className="text-gray-500">선호 성별</span><div className="font-medium">{genderLabels[campaign.creator_gender] ?? campaign.creator_gender}</div></div>}
            {campaign.creator_age_group && <div><span className="text-gray-500">선호 연령대</span><div className="font-medium">{ageLabels[campaign.creator_age_group] ?? campaign.creator_age_group}</div></div>}
          </div>
          {campaign.creator_requirements && (
            <div className="mt-3 text-sm"><span className="text-gray-500">추가 요구사항</span><p className="mt-1 text-gray-700">{campaign.creator_requirements}</p></div>
          )}
        </Card>
      )}

      {(campaign.brief_product_name || campaign.brief_product_detail || campaign.brief_tone) && (
        <Card>
          <div className="font-semibold text-gray-800 mb-3">콘텐츠 가이드</div>
          <div className="space-y-3 text-sm">
            {campaign.brief_product_name && <div><span className="text-gray-500">제품/서비스명</span><div className="font-medium">{campaign.brief_product_name}</div></div>}
            {campaign.brief_product_detail && <div><span className="text-gray-500">상세 설명</span><p className="mt-1 text-gray-700 whitespace-pre-wrap">{campaign.brief_product_detail}</p></div>}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {campaign.brief_tone && <div><span className="text-gray-500">톤앤매너</span><div className="font-medium">{campaign.brief_tone}</div></div>}
              {campaign.brief_style && <div><span className="text-gray-500">콘텐츠 형식</span><div className="font-medium">{campaign.brief_style}</div></div>}
              {campaign.brief_target_audience && <div><span className="text-gray-500">타겟 소비자층</span><div className="font-medium">{campaign.brief_target_audience}</div></div>}
            </div>
            {campaign.brief_key_messages && <div><span className="text-gray-500">핵심 메시지</span><p className="mt-1 text-gray-700 whitespace-pre-wrap">{campaign.brief_key_messages}</p></div>}
            {campaign.brief_avoid && <div><span className="text-gray-500">금지 사항</span><p className="mt-1 text-red-600 whitespace-pre-wrap">{campaign.brief_avoid}</p></div>}
            {campaign.brief_hashtags && <div><span className="text-gray-500">해시태그</span><div className="font-medium">{campaign.brief_hashtags}</div></div>}
          </div>
        </Card>
      )}

      {(campaign.utm_link || campaign.promo_code || kpiGoals.length > 0) && (
        <Card>
          <div className="font-semibold text-gray-800 mb-3">성과 추적 요청</div>
          <div className="space-y-2 text-sm">
            {campaign.utm_link && <div><span className="text-gray-500">UTM 링크</span><div className="font-medium break-all text-brand-purple">{campaign.utm_link}</div></div>}
            {campaign.promo_code && <div><span className="text-gray-500">할인코드</span><div className="font-mono font-bold text-lg text-brand-purple">{campaign.promo_code}</div></div>}
            {kpiGoals.length > 0 && (
              <div><span className="text-gray-500">목표 KPI</span><div className="mt-1 flex flex-wrap gap-1">{kpiGoals.map((k) => <Badge key={k} tone="purple">{kpiLabel(k)}</Badge>)}</div></div>
            )}
          </div>
        </Card>
      )}

      {myApplication && (
        <Card>
          <div className="font-semibold text-gray-800 mb-2">내 참여 상태</div>
          <div className="flex items-center gap-2">
            <StatusBadge status={myApplication.status} />
            <span className="text-sm text-gray-600">
              {myApplication.status === "applied" && "신청이 접수되었습니다. 승인을 기다려 주세요."}
              {myApplication.status === "approved" && "승인된 이전 방식 참여입니다. 새 작업은 아래 '캠페인 참여'에서 진행해 주세요."}
              {myApplication.status === "rejected" && "이번 캠페인에는 선발되지 않았습니다."}
            </span>
          </div>
        </Card>
      )}

      {myDeliveries.length > 0 && (
        <Card>
          <div className="font-semibold text-gray-800 mb-3">이전 방식 납품 내역 ({myDeliveries.length}건)</div>
          <div className="space-y-2">
            {myDeliveries.map((d) => (
              <div key={d.id} className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 px-3 py-2 text-sm">
                <div>
                  <span className="font-medium">{PLATFORM_LABELS[d.platform]}</span>
                  {d.post_url && <a href={safeHref(d.post_url)} target="_blank" rel="noreferrer" className="ml-2 text-brand-purple underline">게시물 보기</a>}
                  {d.description && <p className="mt-0.5 text-xs text-gray-500">{d.description}</p>}
                </div>
                <div className="text-right">
                  <StatusBadge status={d.status} />
                  {d.reward_amount > 0 && <div className="text-xs font-medium text-green-600">{formatKRW(d.reward_amount)}</div>}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {isCampaignActive(campaign) && (campaign.distribution_count > 0 || (campaign.video_production_count ?? 0) > 0) && (
        <Card>
          <div className="font-semibold text-gray-800 mb-3">캠페인 참여</div>
          {opensOn && <p className="mb-3 rounded-xl bg-violet-50 px-4 py-3 text-sm font-semibold text-violet-900">{opensOn}부터 신청할 수 있습니다.</p>}
          {closed && !myDeployPt && !myVideoPt && <p className="mb-3 rounded-xl bg-gray-100 px-4 py-3 text-sm font-semibold text-gray-600">모집이 종료되어 신청할 수 없습니다.</p>}
          <div className="space-y-4">

            {campaign.distribution_count > 0 && (
              <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-blue-800">배포 참여</div>
                    <div className="text-xs text-blue-600 mt-0.5">배포 건수: {campaign.distribution_count}건</div>
                  </div>
                  {canApply(myDeployPt) && !deployBlock && (
                    <form action={joinParticipationAction} className="flex flex-wrap items-center gap-2">
                      {options.length > 1 && (
                        <select name="platform" aria-label="배포할 채널" className="min-h-11 rounded-xl border border-blue-200 bg-white px-3 text-sm">
                          {options.map((o) => <option key={o.platform} value={o.platform}>{PLATFORM_LABELS[o.platform]} · {formatKRW(o.reward)}</option>)}
                        </select>
                      )}
                      <input type="hidden" name="campaign_id" value={campaign.id} />
                      <input type="hidden" name="participation_type" value="deploy" />
                      <SubmitButton size="sm">배포 참여 신청</SubmitButton>
                    </form>
                  )}
                  {myDeployPt && <StatusBadge status={myDeployPt.status} />}
                </div>

                {canApply(myDeployPt) && deployBlock && <p className="mt-2 text-sm text-blue-800">{deployBlock}</p>}
                {myDeployPt && (
                  <div className="mt-2 text-xs text-blue-700">
                    {myDeployPt.status === "applied" && "참여 신청 완료. 운영자의 선발 승인을 기다리세요."}
                    {myDeployPt.status === "accepted" && (campaign.campaign_type === "blog_post" ? "인증한 블로그에 글을 게시하고 공개된 글 주소를 제출하세요." : campaign.campaign_type === "instagram_post" ? "Instagram 피드에 게시하고 공개 게시물 주소를 제출하세요." : "배정된 영상으로 배포 후 링크를 제출하세요. 영상은 캠페인 목록에서 받을 수 있습니다.")}
                    {myDeployPt.status === "application_rejected" && "이번 캠페인에는 선발되지 않았습니다."}
                    {myDeployPt.status === "deploy_submitted" && "제출 완료. 운영자 검토 중입니다."}
                    {myDeployPt.status === "deploy_approved" && "승인 완료!"}
                    {myDeployPt.status === "completed" && "완료! 수익이 지급되었습니다."}
                    {cancelledByReviewer(myDeployPt) && `선발이 취소되었습니다. 이 캠페인에는 다시 신청할 수 없습니다.${myDeployPt.rejection_reason ? ` (사유: ${myDeployPt.rejection_reason})` : ""}`}
                  </div>
                )}

                {myDeployPt && myDeployPt.status === "deploy_submitted" && myDeployPt.deploy_link && (
                  <div className="mt-2 text-xs text-gray-600">
                    제출 링크:{" "}
                    <a href={safeHref(myDeployPt.deploy_link)} target="_blank" rel="noreferrer" className="text-brand-purple underline break-all">{myDeployPt.deploy_link}</a>
                  </div>
                )}

                {myDeployPt && myDeployPt.status === "deploy_rejected" && (
                  <div className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                    수정 요청: {myDeployPt.rejection_reason ?? "사유 없음"}
                  </div>
                )}

                {dueNotice(myDeployPt)}
                {myDeployPt && !workOver(myDeployPt) && (myDeployPt.status === "accepted" || myDeployPt.status === "deploy_rejected") && (
                  <form action={submitParticipationWorkAction} className="mt-3 space-y-3 border-t border-blue-100 pt-3">
                    <input type="hidden" name="participation_id" value={myDeployPt.id} />
                    <input type="hidden" name="campaign_id" value={campaign.id} />
                    <div>
                      <label className="text-xs font-medium text-blue-700 block mb-1">배포 링크 (SNS 게시물 URL)</label>
                      <input name="deploy_link" type="url" placeholder={campaign.campaign_type === "blog_post" ? "https://blog.naver.com/아이디/글번호" : campaign.campaign_type === "instagram_post" ? "https://www.instagram.com/p/..." : "공개 게시물 주소"} required
                        className="w-full rounded-xl border border-blue-200 px-3 py-2 text-sm focus:border-brand-purple focus:outline-none" />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-blue-700 block mb-1">메모 (선택)</label>
                      <textarea name="note" rows={2} placeholder="배포 관련 특이사항이 있으면 입력해주세요."
                        className="w-full rounded-xl border border-blue-200 px-3 py-2 text-sm focus:border-brand-purple focus:outline-none" />
                    </div>
                    <SubmitButton size="sm">배포 링크 제출</SubmitButton>
                  </form>
                )}
              </div>
            )}

            {(campaign.video_production_count ?? 0) > 0 && (
              <div className="rounded-xl border border-purple-100 bg-purple-50 px-4 py-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-purple-800">영상제작 참여</div>
                    <div className="text-xs text-purple-600 mt-0.5">영상제작 건수: {campaign.video_production_count}건</div>
                  </div>
                  {canApply(myVideoPt) && !videoBlock && (
                    <form action={joinParticipationAction}>
                      <input type="hidden" name="campaign_id" value={campaign.id} />
                      <input type="hidden" name="participation_type" value="video_production" />
                      <SubmitButton size="sm">영상제작 참여 신청</SubmitButton>
                    </form>
                  )}
                  {myVideoPt && <StatusBadge status={myVideoPt.status} />}
                </div>

                {canApply(myVideoPt) && videoBlock && <p className="mt-2 text-sm text-purple-800">{videoBlock}</p>}
                {myVideoPt && (
                  <div className="mt-2 text-xs text-purple-700">
                    {myVideoPt.status === "applied" && "참여 신청 완료. 운영자의 선발 승인을 기다리세요."}
                    {myVideoPt.status === "accepted" && "선발되었습니다! 영상을 제작해 제출하세요."}
                    {myVideoPt.status === "application_rejected" && "이번 캠페인에는 선발되지 않았습니다."}
                    {myVideoPt.status === "video_submitted" && "제출 완료. 운영자 검토 중입니다."}
                    {myVideoPt.status === "video_approved" && "영상 승인 완료!"}
                    {myVideoPt.status === "completed" && "완료! 수익이 지급되었습니다."}
                    {cancelledByReviewer(myVideoPt) && `선발이 취소되었습니다. 이 캠페인에는 다시 신청할 수 없습니다.${myVideoPt.rejection_reason ? ` (사유: ${myVideoPt.rejection_reason})` : ""}`}
                  </div>
                )}

                {myVideoPt && myVideoPt.status === "video_submitted" && myVideoPt.video_url && (
                  <div className="mt-2 text-xs text-gray-600">
                    제출 영상:{" "}
                    <a href={safeHref(myVideoPt.video_url)} target="_blank" rel="noreferrer" className="text-brand-purple underline break-all">{myVideoPt.video_url}</a>
                  </div>
                )}

                {myVideoPt && myVideoPt.status === "video_rejected" && (
                  <div className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                    수정 요청: {myVideoPt.rejection_reason ?? "사유 없음"}
                  </div>
                )}

                {dueNotice(myVideoPt)}
                {myVideoPt && !workOver(myVideoPt) && (myVideoPt.status === "accepted" || myVideoPt.status === "video_rejected") && (
                  <form action={submitParticipationWorkAction} className="mt-3 space-y-3 border-t border-purple-100 pt-3">
                    <input type="hidden" name="participation_id" value={myVideoPt.id} />
                    <input type="hidden" name="campaign_id" value={campaign.id} />
                    <div>
                      <label className="text-xs font-medium text-purple-700 block mb-1">영상 URL (Google Drive, Dropbox, YouTube 비공개 링크 등)</label>
                      <input name="video_url" type="url" placeholder="https://drive.google.com/..." required
                        className="w-full rounded-xl border border-purple-200 px-3 py-2 text-sm focus:border-brand-purple focus:outline-none" />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-purple-700 block mb-1">제작 메모 (선택)</label>
                      <textarea name="note" rows={2} placeholder="영상 제작 관련 특이사항이 있으면 입력해주세요."
                        className="w-full rounded-xl border border-purple-200 px-3 py-2 text-sm focus:border-brand-purple focus:outline-none" />
                    </div>
                    <SubmitButton size="sm">영상 제출</SubmitButton>
                  </form>
                )}
              </div>
            )}

          </div>
        </Card>
      )}
    </div>
  );
}
