// ===========================================================================
// 캠페인 참여/검수/정산 공용 워크플로우 (운영자 ↔ 관리자 ↔ 크리에이터)
// ---------------------------------------------------------------------------
// API 라우트와 서버 액션이 같은 규칙을 쓰도록 비즈니스 로직을 한 곳에 모았다.
// 모든 함수는 db 스냅샷을 직접 수정하므로 반드시 tx() 내부에서 호출한다.
// ===========================================================================

import { activeAgencyOwner, isAgency } from "./agency";
import { cancelledByReviewer } from "./participation-rules";
import { autoApproveMs, endOfDateMs, ensureWorkTime, reviewDays, reviewRemindMs, reworkDays, workDueMs, submissionDeadlineMs } from "./deadlines";
import { genId } from "./crypto";
import { formatDate } from "./date";
import { campaignEligibility, deployablePlatforms, participationCapacity, platformCapacity, platformTargets } from "./campaign-eligibility";
import {
  allocateVideoForParticipation,
  hasVideoPool,
  isDistributionUnlocked,
  markVideoDistributed,
  releaseVideo,
  syncCampaignVideos,
} from "./distribution";
import { statusLabel } from "./labels";
import { computeCampaignCost, creatorDeployPayout, creatorVideoPayout, pricingDbForCampaign } from "./queries";
import { addPointTx, addPointTxOnce, addWalletTxOnce, audit, ensurePointWallet, notifyUser } from "./services";
import type {
  AdCampaign,
  CampaignParticipation,
  Database,
  NotificationCategory,
  Profile,
  SocialPlatform,
} from "./schema";
import { PLATFORM_LABELS, displayName } from "./schema";
import { proOnlyError } from "./membership";
import { isPostOnPlatform, isPostUrl, postKey } from "./post-url";
import { isHttpUrl } from "./url";

const now = () => new Date().toISOString();

export type ParticipationType = "deploy" | "video_production";

export type WorkflowResult<T = unknown> =
  | { ok: true; status: 200; body: T; message: string }
  | { ok: false; status: number; error: string };

function fail(status: number, error: string): WorkflowResult<never> {
  return { ok: false, status, error };
}

// --- 캠페인 상태 --------------------------------------------------------------

/** 크리에이터가 참여/제출할 수 있는 캠페인 상태 ("submitted" 는 구버전 흐름 호환) */
export const ACTIVE_CAMPAIGN_STATUSES = ["recruiting", "published", "in_progress", "submitted"] as const;

export function isCampaignActive(campaign: AdCampaign): boolean {
  return (ACTIVE_CAMPAIGN_STATUSES as readonly string[]).includes(campaign.status);
}

/** 크리에이터에게 공개되는 캠페인인가 (모집·진행·완료). 검토중/반려/취소는 비공개 */
export function isCampaignPublicToCreators(campaign: AdCampaign): boolean {
  return isCampaignActive(campaign) || campaign.status === "completed";
}

/** 크리에이터가 이 캠페인을 열람할 수 있는가 (공개 캠페인 또는 본인 참여 이력 존재) */
export function canCreatorViewCampaign(db: Database, creatorId: string, campaign: AdCampaign): boolean {
  if (isCampaignPublicToCreators(campaign)) return true;
  return (
    (db.campaign_participations ?? []).some((p) => p.campaign_id === campaign.id && p.creator_id === creatorId) ||
    db.campaign_applications.some((a) => a.campaign_id === campaign.id && a.creator_id === creatorId) ||
    db.campaign_deliveries.some((d) => d.campaign_id === campaign.id && d.creator_id === creatorId)
  );
}

/**
 * 마감일(YYYY-MM-DD)이 지났는가. 한국 시간 기준으로 마감일 "당일 23:59:59"까지 허용한다.
 * (기존: new Date("YYYY-MM-DD") = UTC 자정 → 한국 시간 오전 9시에 조기 마감되던 문제)
 */
export function isPastDeadline(endDate: string | null | undefined, at: number = Date.now()): boolean {
  const t = endOfDateMs(endDate);
  return t !== null && t < at;
}

/** 모집 시작일(한국 시간 0시) 전인가. 시작일이 없으면 바로 모집한다 */
export function isBeforeStart(startDate: string | null | undefined, at: number = Date.now()): boolean {
  if (!startDate) return false;
  const t = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(startDate) ? `${startDate}T00:00:00+09:00` : startDate);
  return !Number.isNaN(t) && t > at;
}

/** 캠페인 유형이 해당 참여 유형을 모집하는가 */
export function campaignAcceptsType(campaign: AdCampaign, type: ParticipationType): boolean {
  if (type === "deploy") {
    return campaign.campaign_type !== "create_only" && (campaign.distribution_count ?? 0) > 0;
  }
  // 영상 제작 참여: 제작+배포 / 단순 제작
  if (!["create_and_distribute", "create_only"].includes(campaign.campaign_type)) return false;
  return (campaign.video_production_count ?? 0) > 0;
}

export function participationTypeOf(p: CampaignParticipation): ParticipationType {
  return p.participation_type ?? "deploy";
}

/** 구버전(campaign_deliveries) 흐름으로 이미 제출·정산된 건이 있는가 — 이중 지급 방지 */
export function hasLegacyDelivery(db: Database, campaignId: string, creatorId: string): boolean {
  return db.campaign_deliveries.some(
    (d) => d.campaign_id === campaignId && d.creator_id === creatorId && d.status !== "rejected"
  );
}

/** 이 역할(크리에이터·운영자)이 이 참여에 이미 분쟁을 신청했는지 (예전 데이터는 감사 로그로 판정) */
export function hasDisputed(db: Database, participation: CampaignParticipation, role: "creator" | "advertiser"): boolean {
  if (participation.disputed_by?.includes(role)) return true;
  return (db.audit_logs ?? []).some((l) => {
    if (l.action !== "open_participation_dispute" || l.target_id !== participation.id) return false;
    return db.profiles.find((p) => p.id === l.actor_id)?.role === role;
  });
}

/** 이 참여에 배정된 배포 영상을 크리에이터가 이미 내려받았는지 */
export function hasDownloadedVideo(db: Database, participationId: string): boolean {
  return (db.campaign_videos ?? []).some((v) => v.assigned_participation_id === participationId && (v.status === "downloaded" || !!v.downloaded_at));
}

/** 관리자는 모든 광고를, 대행사는 직접 등록한 광고만 선발·검수·취소할 수 있다 */
export function managesCampaign(actor: Profile, campaign: AdCampaign): boolean {
  return actor.role === "admin" || (isAgency(actor) && campaign.advertiser_id === actor.id);
}

// --- 알림 헬퍼 ----------------------------------------------------------------

export function adminIds(db: Database): string[] {
  return db.profiles.filter((p) => p.role === "admin" && p.status === "active").map((p) => p.id);
}

export function notifyAdmins(db: Database, params: { title: string; message: string; link?: string }, exceptId?: string): void {
  for (const id of adminIds(db)) {
    if (id === exceptId) continue;
    notifyUser(db, { recipientId: id, ...params });
  }
}

/** 수신자 역할에 맞는 캠페인 링크 */
export function campaignLinkFor(db: Database, recipientId: string, campaignId: string): string {
  const role = db.profiles.find((p) => p.id === recipientId)?.role;
  if (role === "admin") return "/admin/campaigns?tab=all#job-" + campaignId;
  if (role === "advertiser") return "/agency/campaigns/" + campaignId;
  return "/creator/campaigns";
}

/** 광고를 등록한 관리자·대행사에게 알림 (계정이 없거나 정지되었으면 관리자에게 전달) */
export function notifyCampaignOwner(
  db: Database,
  campaign: AdCampaign,
  params: { title: string; message: string; category?: NotificationCategory }
): void {
  const owner = db.profiles.find((p) => p.id === campaign.advertiser_id);
  if (owner?.role === "admin" || activeAgencyOwner(db, campaign)) {
    const recipientId = campaign.advertiser_id;
    notifyUser(db, { recipientId, ...params, link: campaignLinkFor(db, recipientId, campaign.id) });
  } else {
    notifyAdmins(db, { title: params.title, message: params.message, link: "/admin/campaigns" });
  }
}

// --- 파일 소유권 ----------------------------------------------------------------

const PRIVATE_FILE_URL = /^\/api\/files\/([0-9a-f-]{36})$/;

/** /api/files/<id> 형식이면 파일 id 반환 */
export function privateFileIdOf(url: string | null | undefined): string | null {
  const m = (url ?? "").match(PRIVATE_FILE_URL);
  return m ? m[1] : null;
}

/**
 * 제출하려는 주소가 비공개 파일(/api/files/<id>)이면, 그 파일이 제출자 본인의 것인지 확인한다.
 * 외부 http(s) 주소는 true. 남의 파일·존재하지 않는 파일은 false.
 * (제출물 주소에 연결되면 상대방에게 열람 권한이 생기므로 반드시 확인해야 한다)
 */
export function isOwnPrivateFileOrExternal(db: Database, url: string, userId: string): boolean {
  if (!/^\/api\/files\//.test(url)) return true;
  const fileId = privateFileIdOf(url);
  if (!fileId) return false;
  const file = (db.private_files ?? []).find((item) => item.id === fileId);
  return !!file && file.owner_id === userId;
}

// --- 참여 신청 ------------------------------------------------------------------

export function joinParticipation(
  db: Database,
  user: Profile,
  campaignId: string,
  type: ParticipationType,
  requestedPlatform?: string | null
): WorkflowResult<CampaignParticipation & { assigned_video?: unknown }> {
  if (type !== "deploy" && type !== "video_production") return fail(400, "참여 유형이 올바르지 않습니다.");
  // 캠페인 참여는 가입비를 결제한 프로회원만
  const proBlock = proOnlyError(db, user);
  if (proBlock) return fail(403, proBlock);
  const campaign = db.ad_campaigns.find((c) => c.id === campaignId);
  if (!campaign) return fail(404, "캠페인을 찾을 수 없습니다.");
  if (!isCampaignActive(campaign)) return fail(409, "현재 참여할 수 없는 캠페인입니다.");
  if (isPastDeadline(campaign.end_date)) return fail(409, "참여 모집 기한이 종료되었습니다.");
  if (isBeforeStart(campaign.start_date)) return fail(409, `${formatDate(campaign.start_date!)}부터 신청할 수 있습니다.`);
  if (!campaignAcceptsType(campaign, type)) {
    return fail(400, `이 캠페인은 ${type === "deploy" ? "배포" : "영상 제작"} 참여를 모집하지 않습니다.`);
  }
  if (type === "deploy" && hasLegacyDelivery(db, campaign.id, user.id)) {
    return fail(409, "이 캠페인은 이미 이전 방식으로 납품(증빙)을 제출하셨습니다.");
  }

  const eligibility = campaignEligibility(db, user, campaign);
  if (!eligibility.eligible) return fail(403, eligibility.reasons.join(" "));

  if (!db.campaign_participations) db.campaign_participations = [];
  const existing = db.campaign_participations.find(
    (p) => p.campaign_id === campaign.id && p.creator_id === user.id && participationTypeOf(p) === type
  );
  // 본인이 취소한 참여만 다시 신청 가능 (선발 취소·선발 반려·완료 등은 재신청 불가)
  if (existing && existing.status === "cancelled" && existing.cancelled_by && existing.cancelled_by !== "creator") {
    if (!cancelledByReviewer(existing)) return fail(409, "종료된 캠페인 참여입니다. 다시 신청할 수 없습니다.");
    return fail(409, "선발이 취소된 캠페인에는 다시 신청할 수 없습니다.");
  }
  if (existing && existing.status !== "cancelled") return fail(400, "이미 해당 유형으로 참여 중입니다.");

  const capacity = participationCapacity(db, campaign, type);
  if (capacity.full) return fail(409, `${type === "deploy" ? "배포" : "영상 제작"} 모집이 마감되었습니다.`);

  // 배포 참여: 인증된 채널이 있고 플랫폼별 정원이 남은 플랫폼을 배정한다
  let deployPlatform: SocialPlatform | undefined;
  if (type === "deploy" && campaign.platforms.length > 0) {
    const options = deployablePlatforms(db, user.id, campaign);
    if (requestedPlatform) {
      const wanted = requestedPlatform as SocialPlatform;
      if (!campaign.platforms.includes(wanted)) return fail(400, "이 캠페인의 배포 대상 플랫폼이 아닙니다.");
      if (!options.includes(wanted)) {
        return fail(
          409,
          platformCapacity(db, campaign, wanted).full
            ? `${PLATFORM_LABELS[wanted as keyof typeof PLATFORM_LABELS] ?? wanted} 배포 모집이 마감되었습니다.`
            : "선택한 플랫폼의 인증된 채널이 필요합니다."
        );
      }
      deployPlatform = wanted;
    } else {
      if (options.length === 0) {
        return fail(409, platformTargets(campaign) ? "인증된 채널의 플랫폼 배포 모집이 모두 마감되었습니다." : "캠페인 대상 플랫폼의 인증된 채널이 필요합니다.");
      }
      deployPlatform = options[0];
    }
  }

  const isDeployPool = type === "deploy" && hasVideoPool(campaign);
  if (isDeployPool && !isDistributionUnlocked(db, campaign)) {
    return fail(400, "아직 영상 제작·승인이 완료되지 않아 배포를 신청할 수 없습니다.");
  }

  const participation: CampaignParticipation = existing ?? {
    id: genId(),
    campaign_id: campaign.id,
    creator_id: user.id,
    status: "applied",
    participation_type: type,
    applied_at: now(),
    updated_at: now(),
  };
  if (deployPlatform) participation.platform = deployPlatform;

  let assignedVideo: unknown;
  if (isDeployPool) {
    const alloc = allocateVideoForParticipation(db, campaign, user.id, participation.id);
    if (!alloc.ok) {
      return fail(
        400,
        alloc.reason === "exhausted"
          ? "배포 가능한 영상이 없습니다."
          : alloc.reason === "locked"
          ? "아직 영상 제작·승인이 완료되지 않아 배포를 신청할 수 없습니다."
          : "배포 영상 분배에 실패했습니다."
      );
    }
    assignedVideo = alloc.video;
  }

  // 풀 기반 배포는 신청과 동시에 영상이 분배되므로 바로 accepted
  participation.status = isDeployPool ? "accepted" : "applied";
  participation.applied_at = now();
  participation.updated_at = now();
  participation.rejection_reason = undefined;
  participation.dispute_previous_status = undefined;
  participation.dispute_previous_reason = undefined;
  participation.cancelled_by = undefined;
  participation.work_due_at = null;
  if (isDeployPool) ensureWorkTime(campaign, participation, reworkDays(db.settings));
  if (existing) {
    participation.video_url = undefined;
    participation.video_note = undefined;
    participation.deploy_link = undefined;
    participation.deploy_note = undefined;
  } else {
    db.campaign_participations.push(participation);
  }

  notifyCampaignOwner(db, campaign, {
    title: isDeployPool ? "새 배포 참여자가 배정되었습니다" : "새 광고 참여 신청",
    message: `${campaign.title} · ${type === "deploy" ? `배포${deployPlatform ? `(${PLATFORM_LABELS[deployPlatform as keyof typeof PLATFORM_LABELS] ?? deployPlatform})` : ""}` : "영상 제작"} · ${displayName(user)}`,
    category: "participation",
  });
  audit(db, { actorId: user.id, action: "join_participation", targetTable: "campaign_participations", targetId: participation.id });
  return {
    ok: true,
    status: 200,
    body: assignedVideo ? { ...participation, assigned_video: assignedVideo } : participation,
    message: isDeployPool ? "배포 참여가 확정되었습니다. 배정된 영상을 확인하세요." : "참여 신청이 완료되었습니다.",
  };
}

// --- 작업물 제출 ------------------------------------------------------------------

/** 검수 기한을 지금부터 다시 센다 */
function startReviewClock(participation: CampaignParticipation): void {
  participation.submitted_at = now();
  participation.review_reminded_at = null;
  participation.review_escalated_at = null;
}

export function submitParticipationWork(
  db: Database,
  user: Profile,
  participation: CampaignParticipation,
  input: { url: string; note?: string }
): WorkflowResult<CampaignParticipation> {
  if (participation.creator_id !== user.id) return fail(403, "본인 참여 건만 제출할 수 있습니다.");
  const proBlock = proOnlyError(db, user);
  if (proBlock) return fail(403, proBlock);
  const campaign = db.ad_campaigns.find((c) => c.id === participation.campaign_id);
  if (!campaign) return fail(404, "캠페인을 찾을 수 없습니다.");
  if (!isCampaignActive(campaign)) return fail(409, "진행 중인 캠페인만 제출할 수 있습니다.");
  const due = workDueMs(campaign, participation);
  if (due !== null && due < Date.now()) return fail(409, "제출 기한이 종료되었습니다.");

  const type = participationTypeOf(participation);
  const allowed = type === "video_production" ? ["accepted", "video_rejected"] : ["accepted", "deploy_rejected"];
  if (!allowed.includes(participation.status)) return fail(409, "승인된 참여 건 또는 반려된 작업만 제출할 수 있습니다.");

  const url = input.url.trim();
  const fileId = privateFileIdOf(url);
  if (fileId) {
    // 비공개 업로드 파일은 영상 제출에만, 그리고 본인이 올린 파일만 허용
    if (type !== "video_production") return fail(400, "배포 링크는 SNS 게시물 주소(http/https)여야 합니다.");
    const file = (db.private_files ?? []).find((f) => f.id === fileId);
    if (!file || file.owner_id !== user.id) return fail(403, "본인이 업로드한 파일만 제출할 수 있습니다.");
  } else {
    let valid = false;
    try {
      const parsed = new URL(url);
      valid = parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      valid = false;
    }
    if (!valid) return fail(400, "유효한 http(s) 작업물 URL이 필요합니다.");
  }

  if (type === "deploy" && (campaign.campaign_type === "instagram_post" || campaign.campaign_type === "blog_post")) {
    const post = new URL(url);
    const isInstagram = /^(www\.|m\.)?instagram\.com$/.test(post.hostname);
    if (post.username || post.password || post.port || post.protocol !== "https:") return fail(400, "공개된 HTTPS 게시물 주소를 제출하세요.");
    if (campaign.campaign_type === "instagram_post") {
      if (!isInstagram || !/^\/(?:[\w.]+\/)?p\/[A-Za-z0-9_-]+\/?$/.test(post.pathname)) return fail(400, "Instagram 피드의 게시물 주소를 입력해 주세요.");
    } else {
      const channels = db.social_accounts.filter(a => a.creator_id === user.id && a.platform === "blog" && a.verified_status === "verified");
      const matches = channels.some(a => {
        try {
          const channel = new URL(a.channel_url);
          const host = (u: URL) => u.hostname.replace(/^(?:www|m)\./, "");
          if (host(post) !== host(channel)) return false;
          const base = channel.pathname.replace(/\/+$/, "");
          const path = post.pathname.replace(/\/+$/, "");
          if (host(post) === "blog.naver.com") {
            const id = channel.searchParams.get("blogId") || base.split("/")[1];
            return !!id && ((path.startsWith("/" + id + "/") && /^\d+$/.test(path.split("/")[2])) ||
              (path === "/PostView.naver" && post.searchParams.get("blogId") === id && /^\d+$/.test(post.searchParams.get("logNo") || "")));
          }
          return path.startsWith(base + "/") || (path === base && !!post.searchParams.get("p"));
        } catch { return false; }
      });
      if (!matches || isInstagram) return fail(400, "인증한 블로그에 게시한 개별 글의 주소를 입력해 주세요.");
    }
  }

  if (type === "deploy") {
    const targets = participation.platform ? [participation.platform] : campaign.platforms;
    if (targets.length > 0 && !targets.some((platform) => isPostOnPlatform(url, platform))) {
      return fail(400, `${targets.map((platform) => PLATFORM_LABELS[platform] ?? platform).join(", ")}에 올린 게시물의 주소를 입력해 주세요.`);
    }
    if (targets.length > 0 && !targets.some((platform) => isPostUrl(url, platform))) {
      return fail(400, "채널 주소가 아니라 이 캠페인을 위해 올린 개별 게시물의 주소를 입력해 주세요.");
    }
    // 게시물 하나로 수익을 두 번 받지 못하게 한다
    const key = postKey(url);
    const used = (db.campaign_participations ?? []).some((p) =>
      p.id !== participation.id && !["cancelled", "application_rejected", "rejected"].includes(p.status) &&
      isHttpUrl(p.deploy_link) && postKey(p.deploy_link!) === key) ||
      db.campaign_deliveries.some((d) => d.status !== "rejected" && isHttpUrl(d.post_url) && postKey(d.post_url!) === key);
    if (used) return fail(409, "이미 다른 캠페인에 제출된 게시물입니다. 이 캠페인을 위해 올린 게시물의 주소를 입력해 주세요.");
  }

  const note = input.note?.trim() || undefined;
  participation.rejection_reason = undefined;
  participation.updated_at = now();
  startReviewClock(participation);
  if (type === "video_production") {
    participation.status = "video_submitted";
    participation.video_url = url;
    participation.video_note = note;
  } else {
    participation.status = "deploy_submitted";
    participation.deploy_link = url;
    participation.deploy_note = note;
  }
  notifyCampaignOwner(db, campaign, {
    title: "광고 작업물이 제출되었습니다",
    message: `${campaign.title} · ${type === "deploy" ? "배포" : "영상 제작"} · ${displayName(user)}`,
    category: "submission",
  });
  audit(db, { actorId: user.id, action: "submit_work", targetTable: "campaign_participations", targetId: participation.id });
  return { ok: true, status: 200, body: participation, message: "제출이 완료되었습니다. 검토를 기다려 주세요." };
}

// --- 선발/검수 ---------------------------------------------------------------------

/** 제출되어 검수를 기다리는 상태 */
const SUBMITTED_STATUSES = ["video_submitted", "video_approved", "deploy_submitted"];

function workDueNote(campaign: AdCampaign, participation: CampaignParticipation): string {
  const due = workDueMs(campaign, participation);
  return due === null ? "" : ` · ${formatDate(due)}까지 다시 제출`;
}

/** 새 작업을 맡길 수 없는 회원이면 이유를, 맡길 수 있으면 null */
export function memberBlockReason(db: Database, creatorId: string): string | null {
  const member = db.profiles.find((p) => p.id === creatorId);
  if (!member || member.status === "withdrawn") return "탈퇴한 회원이라 선정할 수 없습니다.";
  if (member.status !== "active") return "이용이 정지된 회원이라 선정할 수 없습니다.";
  return proOnlyError(db, member) ? "일반회원으로 바뀐 회원이라 선정할 수 없습니다." : null;
}

/** 제작이 모두 끝나 배포 모집이 열리면, 찜해 둔 회원에게 알린다 */
function notifyDistributionOpen(db: Database, campaign: AdCampaign): void {
  if (campaign.campaign_type !== "create_and_distribute" || (campaign.distribution_count ?? 0) <= 0) return;
  if (!isCampaignActive(campaign) || isPastDeadline(campaign.end_date) || !isDistributionUnlocked(db, campaign)) return;
  const deploys = (db.campaign_participations ?? []).filter((p) => p.campaign_id === campaign.id && participationTypeOf(p) === "deploy");
  if (deploys.length > 0) return;
  for (const f of db.campaign_favorites ?? []) {
    if (f.campaign_id !== campaign.id) continue;
    notifyUser(db, { recipientId: f.creator_id, title: "찜한 캠페인의 배포 모집이 시작되었습니다", message: campaign.title, link: "/creator/campaigns?tab=favorites", category: "campaign_status" });
  }
}

function payParticipationReward(db: Database, campaign: AdCampaign, p: CampaignParticipation, memoPrefix: string): void {
  const isVideo = participationTypeOf(p) === "video_production";
  addWalletTxOnce(db, {
    userId: p.creator_id,
    type: "campaign_reward",
    // 배포: 플랫폼별 건수로 결제된 캠페인은 배정 플랫폼 단가로 지급.
    // 그 외(플랫폼 평균 단가로 결제된 캠페인·플랫폼 정보 없는 구버전 참여)는 대상 플랫폼 평균 단가 — 운영자 청구 기준과 일치
    amount: isVideo
      ? creatorVideoPayout(db, campaign.video_duration_tier, campaign)
      : creatorDeployPayout(db, p.platform && platformTargets(campaign) && campaign.platforms.includes(p.platform) ? [p.platform] : campaign.platforms, campaign),
    status: "available",
    relatedTable: "campaign_participations",
    relatedId: p.id,
    memo: `${memoPrefix}${isVideo ? "영상제작" : "배포"} 완료 수익: ${campaign.title}`,
  });
}

/**
 * 운영자(본인 캠페인)·관리자의 참여 선발/작업 검수.
 * - applied → accepted | application_rejected
 * - video_submitted/video_approved → completed(지급) | video_rejected
 * - deploy_submitted → completed(지급) | deploy_rejected
 * - accepted/video_rejected/deploy_rejected → cancelled (reject = 선발 취소)
 * actor 가 null 이면 검수 기한이 지나 시스템이 자동 승인하는 경우다.
 */
export function reviewParticipation(
  db: Database,
  actor: Profile | null,
  participation: CampaignParticipation,
  decision: "approve" | "reject",
  reason?: string
): WorkflowResult<CampaignParticipation> {
  if (decision !== "approve" && decision !== "reject") return fail(400, "decision은 approve 또는 reject여야 합니다.");
  const campaign = db.ad_campaigns.find((c) => c.id === participation.campaign_id);
  if (!campaign) return fail(404, "캠페인을 찾을 수 없습니다.");
  if (actor && !managesCampaign(actor, campaign)) {
    return fail(403, "본인 캠페인만 승인할 수 있습니다.");
  }
  const type = participationTypeOf(participation);
  const trimmedReason = reason?.trim() || "";
  const submitted = SUBMITTED_STATUSES.includes(participation.status);
  if (!actor && (!submitted || decision !== "approve")) return fail(403, "자동으로 처리할 수 없는 작업입니다.");
  if (submitted && decision === "reject" && trimmedReason.length < 2) {
    return fail(400, "회원이 무엇을 고쳐야 하는지 수정 요청 사유를 입력해 주세요.");
  }

  if (participation.status === "applied") {
    if (decision === "approve") {
      if (!isCampaignActive(campaign)) return fail(409, "진행 중인 캠페인이 아닙니다.");
      const inactive = memberBlockReason(db, participation.creator_id);
      if (inactive) return fail(409, inactive);
      // 모집이 끝난 뒤에도 제출 마감 전이면 이미 신청한 회원을 선발할 수 있다
      const closes = submissionDeadlineMs(campaign);
      if (closes !== null && closes < Date.now()) return fail(409, "제출 마감일이 지나 선발할 수 없습니다.");
      const cap = participationCapacity(db, campaign, type);
      // 자신(applied)도 active 에 포함되므로, 선발 확정(accepted/진행) 인원 기준으로 다시 계산
      const committed = (db.campaign_participations ?? []).filter(
        (x) =>
          x.campaign_id === campaign.id &&
          participationTypeOf(x) === type &&
          x.id !== participation.id &&
          !["applied", "cancelled", "application_rejected", "rejected"].includes(x.status)
      ).length;
      if (cap.limit > 0 && committed >= cap.limit) return fail(409, "모집 인원이 이미 모두 선발되었습니다.");
      participation.status = "accepted";
      ensureWorkTime(campaign, participation, reworkDays(db.settings));
    } else {
      participation.status = "application_rejected";
      participation.rejection_reason = trimmedReason || "선발되지 않았습니다.";
      releaseVideo(db, participation.id);
    }
  } else if (participation.status === "video_submitted" || participation.status === "video_approved") {
    if (decision === "approve") {
      participation.status = "completed";
      participation.rejection_reason = undefined;
      syncCampaignVideos(db, campaign);
      payParticipationReward(db, campaign, participation, "");
      notifyDistributionOpen(db, campaign);
    } else {
      participation.status = "video_rejected";
      participation.rejection_reason = trimmedReason;
      ensureWorkTime(campaign, participation, reworkDays(db.settings));
    }
  } else if (participation.status === "deploy_submitted") {
    if (decision === "approve") {
      if (hasLegacyDelivery(db, campaign.id, participation.creator_id)) {
        return fail(409, "이 크리에이터는 이전 방식 납품으로 이미 정산 대상입니다. 관리자에게 문의하세요.");
      }
      participation.status = "completed";
      participation.rejection_reason = undefined;
      markVideoDistributed(db, participation.id);
      payParticipationReward(db, campaign, participation, "");
    } else {
      participation.status = "deploy_rejected";
      participation.rejection_reason = trimmedReason;
      ensureWorkTime(campaign, participation, reworkDays(db.settings));
    }
  } else if (["accepted", "video_rejected", "deploy_rejected"].includes(participation.status) && decision === "reject") {
    // 선발 취소: 선발 후 작업하지 않는(또는 반려 뒤 재제출하지 않는) 크리에이터를 내보내 자리를 비운다
    // 배정 영상을 이미 내려받은(배포 작업을 시작했을 수 있는) 크리에이터는 운영자가 일방적으로 내보낼 수 없다 → 관리자 판단
    if (actor?.role !== "admin" && hasDownloadedVideo(db, participation.id)) {
      return fail(409, "크리에이터가 배정 영상을 이미 내려받아 선발을 취소할 수 없습니다. 작업이 진행되지 않으면 관리자에게 요청해 주세요.");
    }
    participation.status = "cancelled";
    participation.cancelled_by = "reviewer";
    participation.rejection_reason = trimmedReason || (isAgency(actor) ? "대행사가 선발을 취소했습니다." : "운영팀이 선발을 취소했습니다.");
    releaseVideo(db, participation.id); // 배정 영상을 풀에 반납
  } else {
    return fail(409, `현재 상태(${statusLabel(participation.status)})에서는 처리할 수 없습니다.`);
  }

  participation.updated_at = now();
  const kind = type === "deploy" ? "배포" : "영상 제작";
  const approved = decision === "approve";
  notifyUser(db, {
    recipientId: participation.creator_id,
    title: approved ? "캠페인 참여/작업이 승인되었습니다" : submitted ? "캠페인 작업에 수정 요청이 왔습니다" : "캠페인 참여/작업이 반려되었습니다",
    message: `${campaign.title} · ${kind} · ${statusLabel(participation.status)}${participation.rejection_reason ? ` · ${participation.rejection_reason}` : ""}${submitted && !approved ? workDueNote(campaign, participation) : ""}`,
    link: "/creator/campaigns",
  });
  if (!actor) {
    notifyCampaignOwner(db, campaign, {
      title: "검수 기한이 지나 작업이 자동 승인되었습니다",
      message: `${campaign.title} · ${kind} · 회원에게 수익이 지급되었습니다.`,
    });
  } else if (actor.role === "admin") {
    notifyCampaignOwner(db, campaign, {
      title: approved ? "관리자가 광고 작업을 승인했습니다" : "관리자가 광고 작업을 반려했습니다",
      message: `${campaign.title} · ${kind} · ${statusLabel(participation.status)}`,
      category: "submission",
    });
  }
  audit(db, { actorId: actor?.id ?? null, action: `participation_${decision}_${participation.status}`, targetTable: "campaign_participations", targetId: participation.id });

  if (participation.status === "completed") maybeAutoCompleteCampaign(db, campaign, actor?.id ?? null);
  return { ok: true, status: 200, body: participation, message: approved ? "승인되었습니다." : submitted ? "수정 요청을 보냈습니다." : participation.status === "cancelled" ? "선발을 취소했습니다." : "반려되었습니다." };
}

// --- 분쟁 신청 / 처리 ----------------------------------------------------------------

const DISPUTABLE_STATUSES = ["video_submitted", "deploy_submitted", "video_rejected", "deploy_rejected", "completed"];

export function openDispute(
  db: Database,
  user: Profile,
  participation: CampaignParticipation,
  reason: string
): WorkflowResult<CampaignParticipation> {
  const text = reason.trim();
  if (text.length < 10 || text.length > 2000) return fail(400, "분쟁 사유는 10~2000자로 입력하세요.");
  const campaign = db.ad_campaigns.find((c) => c.id === participation.campaign_id);
  if (!campaign) return fail(404, "캠페인을 찾을 수 없습니다.");
  const allowed =
    user.role === "admin" ||
    (user.role === "creator" && participation.creator_id === user.id) ||
    (user.role === "advertiser" && campaign.advertiser_id === user.id);
  if (!allowed) return fail(403, "분쟁 신청 권한이 없습니다.");
  if (!DISPUTABLE_STATUSES.includes(participation.status)) return fail(409, "현재 상태에서는 분쟁을 신청할 수 없습니다.");
  // 이미 정산·환불·취소된 캠페인은 분쟁으로 되돌릴 수 없다 (관리자 문의로 처리)
  if (["completed", "refunded", "cancelled", "rejected"].includes(campaign.status)) {
    return fail(409, "이미 종료·정산된 캠페인입니다. 이의가 있으면 고객센터로 문의해 주세요.");
  }
  if (user.role !== "admin") {
    // 수익이 이미 지급된(완료) 작업은 크리에이터가 분쟁으로 되돌릴 수 없다
    if (user.role === "creator" && participation.status === "completed") {
      return fail(409, "이미 완료·정산된 작업입니다. 이의가 있으면 고객센터로 문의해 주세요.");
    }
    // 회원 분쟁은 역할별(크리에이터·운영자 각각) 참여당 1회 — 처리 후 반복 신청으로 마감 정산을 계속 막는 것 방지
    const role = user.role as "creator" | "advertiser";
    if (hasDisputed(db, participation, role)) {
      return fail(409, "이 참여에 대한 분쟁은 이미 한 번 신청하셨습니다. 추가 이의는 고객센터로 문의해 주세요.");
    }
    participation.disputed_by = [...(participation.disputed_by ?? []), role];
  }

  participation.dispute_previous_status = participation.status;
  participation.dispute_previous_reason = participation.rejection_reason;
  participation.status = "disputed";
  participation.rejection_reason = `분쟁 신청: ${text}`;
  participation.updated_at = now();
  const recipients = new Set<string>([participation.creator_id, campaign.advertiser_id, ...adminIds(db)]);
  recipients.delete(user.id);
  for (const recipientId of recipients) {
    if (!db.profiles.some((p) => p.id === recipientId)) continue;
    notifyUser(db, {
      recipientId,
      title: "캠페인 분쟁이 접수되었습니다",
      message: `${campaign.title} · ${text.slice(0, 150)}`,
      link: campaignLinkFor(db, recipientId, campaign.id),
    });
  }
  audit(db, { actorId: user.id, action: "open_participation_dispute", targetTable: "campaign_participations", targetId: participation.id, after: { reason: text } });
  return { ok: true, status: 200, body: participation, message: "분쟁이 접수되었습니다. 관리자가 확인 후 처리합니다." };
}

// --- 분쟁 처리 -----------------------------------------------------------------------

export function resolveDispute(
  db: Database,
  admin: Profile,
  participation: CampaignParticipation,
  decision: "restore" | "complete" | "cancel",
  memo?: string
): WorkflowResult<CampaignParticipation> {
  if (admin.role !== "admin") return fail(403, "관리자 권한이 필요합니다.");
  if (!["restore", "complete", "cancel"].includes(decision)) return fail(400, "처리 결정을 확인하세요.");
  if (participation.status !== "disputed") return fail(404, "처리할 분쟁을 찾을 수 없습니다.");
  const campaign = db.ad_campaigns.find((c) => c.id === participation.campaign_id);
  if (!campaign) return fail(404, "캠페인을 찾을 수 없습니다.");

  if (decision === "restore") {
    participation.status = participation.dispute_previous_status ?? "accepted";
    // 조정하는 동안 지난 기한 때문에 회원이나 대행사가 불이익을 받지 않게 한다
    if (SUBMITTED_STATUSES.includes(participation.status)) startReviewClock(participation);
    else ensureWorkTime(campaign, participation, reworkDays(db.settings));
  } else if (decision === "cancel") {
    const paidReward = db.wallet_transactions.some(
      (t) => t.related_table === "campaign_participations" && t.related_id === participation.id && t.status !== "cancelled"
    );
    if (paidReward) return fail(409, "이미 지급된 수익이 있어 취소 전 관리자 정산 조정이 필요합니다.");
    participation.status = "cancelled";
    participation.cancelled_by = "admin";
    releaseVideo(db, participation.id); // 배정 영상을 풀에 반납
  } else {
    if (participationTypeOf(participation) === "deploy" && hasLegacyDelivery(db, campaign.id, participation.creator_id)) {
      return fail(409, "이 크리에이터는 이전 방식 납품으로 이미 정산 대상입니다. 이중 지급을 막기 위해 완료 처리할 수 없습니다.");
    }
    participation.status = "completed";
    if (participationTypeOf(participation) === "video_production") {
      syncCampaignVideos(db, campaign);
      notifyDistributionOpen(db, campaign);
    } else markVideoDistributed(db, participation.id);
    payParticipationReward(db, campaign, participation, "분쟁 조정 ");
  }
  // 수정 요청 상태로 돌아가면 회원이 무엇을 고쳐야 하는지 원래 사유가 남아 있어야 한다
  const note = memo?.trim().slice(0, 500) ?? "";
  const reasons = [decision === "restore" ? participation.dispute_previous_reason : "", note && `운영팀 조정: ${note}`];
  participation.rejection_reason = reasons.filter(Boolean).join(" · ") || undefined;
  participation.dispute_previous_status = undefined;
  participation.dispute_previous_reason = undefined;
  participation.updated_at = now();

  const label = decision === "restore" ? "이전 상태로 복원" : decision === "complete" ? "완료·정산" : "참여 취소";
  notifyUser(db, {
    recipientId: participation.creator_id,
    title: "캠페인 분쟁 처리가 완료되었습니다",
    message: `${campaign.title} · ${label}${note ? ` · ${note}` : ""}`,
    link: "/creator/campaigns",
  });
  notifyCampaignOwner(db, campaign, { title: "광고 분쟁 처리가 완료되었습니다", message: `${campaign.title} · ${label}${note ? ` · ${note}` : ""}` });
  audit(db, { actorId: admin.id, action: `resolve_participation_dispute_${decision}`, targetTable: "campaign_participations", targetId: participation.id, after: { memo } });
  if (participation.status === "completed") maybeAutoCompleteCampaign(db, campaign, admin.id);
  return { ok: true, status: 200, body: participation, message: "분쟁 처리가 완료되었습니다." };
}

// --- 종료된 실행사 수수료 -------------------------------------------------------------
// 새 수수료는 만들지 않는다. 예전에 적립한 수수료를 취소·환불 때 되돌리는 코드만 남긴다.

/** 구버전 코드가 만든 수익지갑(pending) 실행사 수수료를 잔액과 함께 취소 */
export function cancelLegacyWalletCommissions(db: Database, campaignId: string): void {
  for (const t of db.wallet_transactions) {
    if (t.related_id !== campaignId || t.type !== "advertiser_commission") continue;
    if (t.status !== "pending" && t.status !== "available") continue;
    const w = db.wallets.find((x) => x.user_id === t.user_id);
    if (w) {
      if (t.status === "pending") w.pending_balance -= t.amount;
      else w.available_balance -= t.amount;
      w.updated_at = now();
    }
    t.status = "cancelled";
    t.updated_at = now();
  }
}

/**
 * 캠페인에 적립된 실행사 수수료를 비율(0~1)만큼 회수한다. — 원래 수수료를 받은 계정에서 회수
 * - 포인트 수수료(type=commission): 받은 실행사별 순액 × 비율만큼 음수 거래 생성
 * - 구버전 수익지갑 수수료(advertiser_commission): 금액을 비율만큼 줄이고 지갑 잔액도 함께 조정
 */
function reverseCampaignCommissions(db: Database, campaign: AdCampaign, ratio: number, memo: string): void {
  const r = Math.max(0, Math.min(1, ratio));
  if (r <= 0) return;
  const byRecipient = new Map<string, number>();
  for (const t of db.point_transactions) {
    if (t.type !== "commission" || t.campaign_id !== campaign.id) continue;
    byRecipient.set(t.advertiser_id, (byRecipient.get(t.advertiser_id) ?? 0) + t.amount);
  }
  for (const [recipientId, net] of byRecipient) {
    const want = r >= 1 ? net : Math.floor(net * r);
    if (want <= 0) continue;
    // 받은 수수료를 이미 사용해 잔액이 부족해도 전액 회수한다 (잔액 마이너스 허용 → 다음 충전·적립에서 상계).
    // 예전에는 잔액 한도까지만 회수해, 대행사는 전액 환불받고 실행사는 수수료를 그대로 갖는 손실이 생겼다.
    const before = ensurePointWallet(db, recipientId).point_balance;
    const txn = addPointTx(db, { advertiserId: recipientId, type: "commission", amount: -want, campaignId: campaign.id, memo, allowNegative: true });
    if (txn.balance_after < 0) {
      const shortfall = Math.min(want, want - Math.max(0, before));
      notifyUser(db, {
        recipientId,
        title: "수수료 회수로 포인트 잔액이 마이너스가 되었습니다",
        message: `${campaign.title} · 회수 ${want.toLocaleString()}P (현재 잔액 ${txn.balance_after.toLocaleString()}P). 다음 충전·수수료 적립에서 먼저 차감됩니다.`,
      });
      notifyAdmins(db, {
        title: "실행사 수수료 회수 — 잔액 부족분 발생",
        message: `${campaign.title} · 부족분 ${shortfall.toLocaleString()}P (실행사 잔액 ${txn.balance_after.toLocaleString()}P)`,
        link: "/admin/campaigns",
      });
    }
  }
  if (r >= 1) {
    cancelLegacyWalletCommissions(db, campaign.id);
    return;
  }
  for (const t of db.wallet_transactions) {
    if (t.related_id !== campaign.id || t.type !== "advertiser_commission") continue;
    if (t.status !== "pending" && t.status !== "available") continue;
    const cut = Math.floor(t.amount * r);
    if (cut <= 0) continue;
    const w = db.wallets.find((x) => x.user_id === t.user_id);
    if (w) {
      if (t.status === "pending") w.pending_balance -= cut;
      else w.available_balance -= cut;
      w.updated_at = now();
    }
    t.amount -= cut;
    t.memo = `${t.memo ?? ""} (미집행분 환불로 ${cut.toLocaleString()}원 차감)`.trim();
    t.updated_at = now();
  }
}

// --- 캠페인 취소 / 정산 --------------------------------------------------------------

const OPEN_PARTICIPATION_STATUSES = ["applied", "accepted", "video_rejected", "deploy_rejected", "revision_requested"];
const PENDING_REVIEW_STATUSES = ["video_submitted", "video_approved", "deploy_submitted", "disputed"];

function closeOpenParticipations(db: Database, campaign: AdCampaign, message: string): void {
  for (const p of db.campaign_participations ?? []) {
    if (p.campaign_id !== campaign.id || !OPEN_PARTICIPATION_STATUSES.includes(p.status)) continue;
    p.status = "cancelled";
    p.cancelled_by = "system";
    p.updated_at = now();
    releaseVideo(db, p.id);
    notifyUser(db, { recipientId: p.creator_id, title: message, message: campaign.title, link: "/creator/campaigns" });
  }
}

/** 완료된 작업량 */
export function campaignProgress(db: Database, campaign: AdCampaign) {
  const parts = (db.campaign_participations ?? []).filter((p) => p.campaign_id === campaign.id);
  const completedVideos = parts.filter((p) => participationTypeOf(p) === "video_production" && p.status === "completed").length;
  const completedDeploysNew = parts.filter((p) => participationTypeOf(p) === "deploy" && p.status === "completed").length;
  const completedDeploysLegacy = db.campaign_deliveries.filter((d) => d.campaign_id === campaign.id && d.status === "approved").length;
  const pendingReview =
    parts.filter((p) => PENDING_REVIEW_STATUSES.includes(p.status)).length +
    db.campaign_deliveries.filter((d) => d.campaign_id === campaign.id && d.status === "submitted").length;
  return {
    completedVideos,
    completedDeploys: completedDeploysNew + completedDeploysLegacy,
    pendingReview,
    // 구버전 단순 제작 캠페인은 video_production_count 없이 distribution_count 를 제작 수로 사용했음
    videoTarget: Math.max(0, campaign.video_production_count ?? (campaign.campaign_type === "create_only" ? campaign.distribution_count ?? 0 : 0)),
    deployTarget: campaign.campaign_type === "create_only" ? 0 : Math.max(0, campaign.distribution_count ?? 0),
  };
}

/** 완료 작업량 기준 소진 포인트 (등록 시 결제 금액을 제작/배포 비율로 안분) */
export function consumedCampaignPoints(db: Database, campaign: AdCampaign): number {
  const prog = campaignProgress(db, campaign);
  // 등록 시점 운영자 단가로 계산 (관리자가 이후 단가를 바꿔도 정산·환불액이 달라지지 않게)
  const priceDb = pricingDbForCampaign(db, campaign);
  const cost = computeCampaignCost(priceDb, {
    campaign_type: campaign.campaign_type,
    platforms: campaign.platforms,
    distribution_count: campaign.distribution_count,
    platform_distributions: campaign.platform_distributions,
    // 등록 시와 같은 방식으로 계산 (구버전 데이터는 undefined → 기존 호환 규칙 적용)
    video_production_count: campaign.video_production_count ?? undefined,
    video_duration_tier: campaign.video_duration_tier ?? null,
  });
  const paid = Math.max(0, campaign.point_spent);
  const computedTotal = cost.distributionCost + cost.creationCost;
  if (paid === 0) return 0;
  if (computedTotal <= 0) {
    // 단가 산정 불가(구버전 데이터) → 목표 대비 완료 비율로 안분
    const target = prog.videoTarget + prog.deployTarget;
    const done = Math.min(prog.completedVideos, prog.videoTarget) + Math.min(prog.completedDeploys, prog.deployTarget);
    if (target <= 0) return done > 0 ? paid : 0; // 목표 불명 + 완료 작업 없음 → 전액 환불
    return Math.min(paid, Math.round((paid * done) / target));
  }
  const ratio = paid / computedTotal;
  const unitVideo = prog.videoTarget > 0 ? (cost.creationCost * ratio) / prog.videoTarget : 0;
  const unitDeploy = prog.deployTarget > 0 ? (cost.distributionCost * ratio) / prog.deployTarget : 0;
  let deployConsumed = unitDeploy * Math.min(prog.completedDeploys, prog.deployTarget);
  // 플랫폼별 배포 건수가 지정된 캠페인: 플랫폼이 기록된 완료 건은 그 플랫폼 청구단가로 소진 처리
  const targets = platformTargets(campaign);
  if (targets && prog.deployTarget > 0) {
    const done: Partial<Record<SocialPlatform, number>> = {};
    for (const p of db.campaign_participations ?? []) {
      if (p.campaign_id !== campaign.id || participationTypeOf(p) !== "deploy" || p.status !== "completed" || !p.platform) continue;
      done[p.platform] = (done[p.platform] ?? 0) + 1;
    }
    let attributed = 0;
    let byPlatform = 0;
    for (const [platform, target] of Object.entries(targets) as [SocialPlatform, number][]) {
      const n = Math.min(done[platform] ?? 0, target);
      attributed += n;
      const rate = priceDb.settings.distribution_rates.find((r) => r.platform === platform);
      byPlatform += n * (rate?.advertiser_charge ?? 0) * ratio;
    }
    const legacy = Math.max(0, Math.min(prog.completedDeploys, prog.deployTarget) - attributed);
    deployConsumed = Math.min(cost.distributionCost * ratio, byPlatform + legacy * unitDeploy);
  }
  const consumed = unitVideo * Math.min(prog.completedVideos, prog.videoTarget) + deployConsumed;
  return Math.min(paid, Math.round(consumed));
}

/**
 * 캠페인 전액 취소·환불 (운영자 본인 또는 관리자). 제출·완료된 작업이 있으면 정산(settleCampaign)을 써야 한다.
 */
export function cancelCampaign(db: Database, actor: Profile, campaignId: string): WorkflowResult<AdCampaign> {
  const campaign = db.ad_campaigns.find((c) => c.id === campaignId);
  if (!campaign) return fail(404, "캠페인을 찾을 수 없습니다.");
  if (!managesCampaign(actor, campaign)) {
    return fail(403, "본인 캠페인만 취소할 수 있습니다.");
  }
  if (["completed", "refunded", "rejected", "cancelled"].includes(campaign.status)) {
    return fail(409, "이미 종료·환불된 캠페인은 취소할 수 없습니다.");
  }
  const prog = campaignProgress(db, campaign);
  const hasWork =
    prog.completedVideos + prog.completedDeploys > 0 ||
    prog.pendingReview > 0 ||
    db.wallet_transactions.some(
      (t) => t.type === "campaign_reward" && t.status !== "cancelled" &&
        ((t.related_table === "campaign_participations" &&
          (db.campaign_participations ?? []).some((p) => p.id === t.related_id && p.campaign_id === campaign.id)) ||
          (t.related_table === "campaign_deliveries" &&
            db.campaign_deliveries.some((d) => d.id === t.related_id && d.campaign_id === campaign.id)))
    );
  if (hasWork) {
    return fail(409, "제출 또는 완료된 작업이 있어 전액 취소할 수 없습니다. 관리자에게 부분 정산(완료 처리)을 요청하세요.");
  }
  // 배정 영상을 내려받은 진행 중 참여가 있으면 운영자는 전액 취소할 수 없다 (크리에이터가 이미 게시했을 수 있음 → 관리자 정산)
  if (actor.role !== "admin" && (db.campaign_participations ?? []).some((p) => p.campaign_id === campaign.id && OPEN_PARTICIPATION_STATUSES.includes(p.status) && hasDownloadedVideo(db, p.id))) {
    return fail(409, "배정 영상을 이미 내려받은 크리에이터가 있어 전액 취소할 수 없습니다. 관리자에게 정산(완료 처리)을 요청하세요.");
  }

  const wasPublished = !!campaign.published_at;
  campaign.status = "refunded";
  campaign.updated_at = now();
  closeOpenParticipations(db, campaign, "캠페인이 취소되었습니다");
  if (campaign.point_spent > 0 && db.profiles.some((p) => p.id === campaign.advertiser_id)) {
    addPointTxOnce(db, {
      advertiserId: campaign.advertiser_id,
      type: "refund",
      amount: campaign.point_spent,
      campaignId: campaign.id,
      memo: `광고 취소 환불: ${campaign.title}`,
    });
  }
  // 실행사 수수료 전액 회수 (포인트 적립분은 받은 계정에서, 구버전 수익지갑 적립분은 취소)
  reverseCampaignCommissions(db, campaign, 1, `캠페인 취소로 수수료 회수 (${campaign.title})`);

  if (actor.role === "admin") {
    notifyCampaignOwner(db, campaign, { title: "관리자가 광고를 취소했습니다", message: `${campaign.title}${campaign.point_spent > 0 ? " · 포인트 전액 환불" : ""}`, category: "campaign_status" });
  } else if (wasPublished) {
    notifyAdmins(db, { title: "대행사가 광고를 취소했습니다", message: campaign.title, link: "/admin/campaigns" });
  }
  audit(db, { actorId: actor.id, action: "cancel_and_refund_campaign", targetTable: "ad_campaigns", targetId: campaign.id });
  return { ok: true, status: 200, body: campaign, message: campaign.point_spent > 0 ? "캠페인이 취소되고 포인트가 환불되었습니다." : "캠페인이 취소되었습니다." };
}

/**
 * 캠페인 완료(정산). 완료된 작업분만 소진 처리하고 나머지 포인트는 운영자에게 환불한다.
 * - 검토 대기(제출됨/분쟁) 건이 있으면 먼저 처리해야 한다.
 * - 진행 중(선발·반려 후 재제출 대기) 참여는 종료(cancelled) 처리 + 배정 영상 반납.
 */
export function settleCampaign(
  db: Database,
  actorId: string | null,
  campaignId: string,
  opts: { auto?: boolean; reason?: string } = {}
): WorkflowResult<AdCampaign & { refund_amount: number }> {
  const campaign = db.ad_campaigns.find((c) => c.id === campaignId);
  if (!campaign) return fail(404, "캠페인을 찾을 수 없습니다.");
  if (!isCampaignActive(campaign)) return fail(409, "진행 중인 캠페인만 완료 처리할 수 있습니다.");
  const prog = campaignProgress(db, campaign);
  if (prog.pendingReview > 0) {
    return fail(409, `검토 대기 중인 제출물(분쟁 포함) ${prog.pendingReview}건을 먼저 처리해 주세요.`);
  }

  const consumed = consumedCampaignPoints(db, campaign);
  const refund = Math.max(0, campaign.point_spent - consumed);

  closeOpenParticipations(db, campaign, "캠페인이 종료되었습니다");
  campaign.status = "completed";
  campaign.updated_at = now();

  if (refund > 0 && db.profiles.some((p) => p.id === campaign.advertiser_id)) {
    addPointTxOnce(db, {
      advertiserId: campaign.advertiser_id,
      type: "refund",
      amount: refund,
      campaignId: campaign.id,
      memo: `광고 정산 미집행분 환불: ${campaign.title}`,
    });
  }

  // 예전에 적립한 실행사 수수료(포인트·수익지갑)가 있으면 환불분 비율만큼 회수한다
  if (refund > 0 && campaign.point_spent > 0) {
    reverseCampaignCommissions(db, campaign, refund / campaign.point_spent, `캠페인 미집행분 환불에 따른 수수료 회수 (${campaign.title})`);
  }

  notifyCampaignOwner(db, campaign, {
    title: "광고가 완료되었습니다",
    message: `${campaign.title}${opts.reason ? ` · ${opts.reason}` : ""}${campaign.point_spent > 0 ? ` · 집행 ${consumed.toLocaleString()}P` : ""}${refund > 0 ? ` · 미집행분 ${refund.toLocaleString()}P 환불` : ""}`,
    category: "campaign_status",
  });
  audit(db, {
    actorId,
    action: opts.auto ? "auto_complete_campaign" : "complete_campaign",
    targetTable: "ad_campaigns",
    targetId: campaign.id,
    after: { consumed, refund, reason: opts.reason ?? null },
  });
  return { ok: true, status: 200, body: { ...campaign, refund_amount: refund }, message: refund > 0 ? `완료 처리되었습니다. 미집행분 ${refund.toLocaleString()}P가 환불되었습니다.` : "완료 처리되었습니다." };
}

/** 모든 모집 건이 완료되면 캠페인을 자동 완료 처리 */
export function maybeAutoCompleteCampaign(db: Database, campaign: AdCampaign, actorId: string | null): void {
  if (!isCampaignActive(campaign)) return;
  const prog = campaignProgress(db, campaign);
  const target = prog.videoTarget + prog.deployTarget;
  if (target <= 0 || prog.pendingReview > 0) return;
  if (prog.completedVideos >= prog.videoTarget && prog.completedDeploys >= prog.deployTarget) {
    settleCampaign(db, actorId, campaign.id, { auto: true });
  }
}

/**
 * 모집이 끝난 진행 중 캠페인을 자동 정산한다 (완료분만 소진, 미집행분 환불, 남은 참여 종료, 알림).
 * - 제출 기한이 남은 회원이 있으면 기한이 지나거나 작업이 모두 끝날 때까지 기다린다.
 * - 검토 대기(제출됨·분쟁) 건이 있는 캠페인은 건너뛰고, 관리자에게 "마감 후 검토 대기" 알림을 1회 보낸다.
 * - 서버 시작 시와 주기적으로(instrumentation) 호출된다. 반드시 tx() 안에서 호출할 것.
 * @returns 정산된 캠페인 수
 */
/** 모집이 끝난 뒤에도 아직 제출 기한이 남은 참여(신청 대기 포함)가 있는가 */
export function hasOpenWork(db: Database, campaign: AdCampaign, at: number = Date.now()): boolean {
  return (db.campaign_participations ?? []).some((p) => {
    if (p.campaign_id !== campaign.id || !OPEN_PARTICIPATION_STATUSES.includes(p.status)) return false;
    const due = p.status === "applied" ? submissionDeadlineMs(campaign) : workDueMs(campaign, p);
    return due === null || due >= at;
  });
}

/** 모집 종료일이 지났는데 아직 진행 상태인 캠페인 id 목록 */
export function expiredActiveCampaignIds(db: Database, at: number = Date.now()): string[] {
  return db.ad_campaigns.filter((c) => isCampaignActive(c) && isPastDeadline(c.end_date, at)).map((c) => c.id);
}

export function sweepExpiredCampaigns(db: Database, at: number = Date.now(), onlyId?: string): number {
  let settled = 0;
  for (const campaign of db.ad_campaigns) {
    if (onlyId && campaign.id !== onlyId) continue;
    if (!isCampaignActive(campaign) || !isPastDeadline(campaign.end_date, at)) continue;
    const prog = campaignProgress(db, campaign);
    if (prog.pendingReview > 0) {
      if (!campaign.expired_review_notified_at) {
        campaign.expired_review_notified_at = now();
        notifyAdmins(db, {
          title: "마감된 광고에 검토 대기 건이 있습니다",
          message: `${campaign.title} · 검토 대기 ${prog.pendingReview}건을 처리하면 자동으로 종료됩니다.`,
          link: "/admin/campaigns",
        });
        notifyCampaignOwner(db, campaign, {
          title: "마감된 광고의 제출물을 검토해 주세요",
          message: `${campaign.title} · 검토 대기 ${prog.pendingReview}건. 검토가 끝나면 자동으로 종료됩니다.`,
          category: "submission",
        });
      }
      continue;
    }
    if (hasOpenWork(db, campaign, at)) continue;
    const result = settleCampaign(db, null, campaign.id, { auto: true, reason: "마감 후 자동 정산" });
    if (result.ok) settled += 1;
  }
  return settled;
}

// --- 검수 기한 ----------------------------------------------------------------------

/** 검수를 기다리는 작업이 있는 진행 중 캠페인 id 목록 */
export function reviewPendingCampaignIds(db: Database): string[] {
  const waiting = new Set((db.campaign_participations ?? []).filter((p) => SUBMITTED_STATUSES.includes(p.status)).map((p) => p.campaign_id));
  return db.ad_campaigns.filter((c) => waiting.has(c.id) && isCampaignActive(c)).map((c) => c.id);
}

/**
 * 검수 기한을 지키게 한다. 회원 수익이 끝없이 묶이지 않도록 하기 위한 절차다.
 * - 기한이 다가오면 대행사(운영팀 광고는 관리자)에게 한 번 알린다.
 * - 대행사 광고는 알린 뒤에도 기한이 지나면 자동 승인하고 수익을 지급한다.
 * - 운영팀 광고이거나 자동 승인할 수 없으면 관리자에게 한 번 넘긴다.
 * 반드시 tx() 안에서 호출할 것.
 * @returns 자동 승인된 작업 수
 */
export function sweepOverdueReviews(db: Database, campaignId: string, at: number = Date.now()): number {
  const campaign = db.ad_campaigns.find((c) => c.id === campaignId);
  if (!campaign) return 0;
  const days = reviewDays(db.settings);
  let approved = 0;
  for (const p of db.campaign_participations ?? []) {
    if (p.campaign_id !== campaign.id || !SUBMITTED_STATUSES.includes(p.status) || !isCampaignActive(campaign)) continue;
    if (!p.review_reminded_at) {
      if (at < reviewRemindMs(p, days)) continue;
      p.review_reminded_at = new Date(at).toISOString();
      const agency = activeAgencyOwner(db, campaign);
      const until = formatDate(autoApproveMs(p, days)!);
      notifyCampaignOwner(db, campaign, {
        title: "검수를 기다리는 작업이 있습니다",
        message: `${campaign.title} · ${agency ? `${until}까지 검수하지 않으면 자동으로 승인되고 회원에게 수익이 지급됩니다.` : `${until}까지 검수해 주세요.`}`,
      });
      continue;
    }
    const due = autoApproveMs(p, days);
    if (due === null || at < due || p.review_escalated_at) continue;
    // 이용이 정지된 회원의 작업은 자동으로 지급하지 않고 관리자가 확인한다
    const suspended = db.profiles.find((x) => x.id === p.creator_id)?.status === "suspended";
    if (!suspended && activeAgencyOwner(db, campaign) && reviewParticipation(db, null, p, "approve").ok) {
      approved += 1;
      continue;
    }
    p.review_escalated_at = new Date(at).toISOString();
    notifyAdmins(db, {
      title: "검수 기한이 지난 작업이 있습니다",
      message: `${campaign.title} · ${suspended ? "정지된 회원의 작업이라 자동 승인하지 않았습니다." : "회원 수익이 묶여 있습니다."} 직접 검수해 주세요.`,
      link: campaignReviewLink(campaign.id),
    });
  }
  return approved;
}

// --- 등록 승인 ----------------------------------------------------------------------

export function campaignReviewLink(id: string): string {
  return `/admin/campaigns?tab=review#job-${id}`;
}

/** 대행사가 등록한 광고를 관리자가 승인(모집 시작)하거나 반려(전액 환불)한다 */
export function decideCampaign(
  db: Database,
  admin: Profile,
  campaignId: string,
  decision: "publish" | "reject",
  memo: string
): WorkflowResult<AdCampaign> {
  const campaign = db.ad_campaigns.find((c) => c.id === campaignId);
  if (!campaign) return fail(404, "광고를 찾을 수 없습니다.");
  if (campaign.status !== "admin_review") return fail(409, "이미 처리된 광고입니다.");
  const text = memo.trim();
  const link = campaignLinkFor(db, campaign.advertiser_id, campaign.id);
  if (decision === "publish") {
    if (isPastDeadline(campaign.end_date)) {
      return fail(409, "모집 종료일이 지나 승인할 수 없습니다. 내용 수정에서 날짜를 바꾸거나 사유를 적어 반려해 주세요.");
    }
    campaign.status = "recruiting";
    campaign.approved_at = now();
    campaign.published_at = now();
    campaign.admin_memo = text || null;
    notifyUser(db, {
      recipientId: campaign.advertiser_id,
      title: "광고가 승인되어 모집을 시작했습니다",
      message: `${campaign.title}${text ? ` · 관리자 메모: ${text}` : ""}`,
      link,
      category: "campaign_status",
    });
  } else {
    if (text.length < 2) return fail(400, "대행사가 고칠 수 있도록 반려 사유를 입력해 주세요.");
    campaign.status = "rejected";
    campaign.admin_memo = text;
    // 포인트 환불 (중복 환불 방지). 결제한 포인트가 없으면 0P 환불 기록을 남기지 않는다
    if (campaign.point_spent > 0) {
      addPointTxOnce(db, {
        advertiserId: campaign.advertiser_id,
        type: "refund",
        amount: campaign.point_spent,
        campaignId: campaign.id,
        memo: `광고 반려 환불: ${campaign.title}`,
      });
    }
    // 구버전 코드가 등록 시점에 만든 실행사 수수료(수익지갑)를 잔액과 함께 취소
    cancelLegacyWalletCommissions(db, campaign.id);
    notifyUser(db, {
      recipientId: campaign.advertiser_id,
      title: campaign.point_spent > 0 ? "광고가 반려되었습니다 (포인트 환불)" : "광고가 반려되었습니다",
      message: `${campaign.title} · 사유: ${text}${campaign.point_spent > 0 ? ` · ${campaign.point_spent.toLocaleString()}P 환불` : ""}`,
      link,
      category: "campaign_status",
    });
  }
  campaign.updated_at = now();
  audit(db, { actorId: admin.id, action: `campaign_${decision}`, targetTable: "ad_campaigns", targetId: campaign.id });
  return {
    ok: true,
    status: 200,
    body: campaign,
    message: decision === "publish" ? "광고를 승인했습니다. 회원 모집이 시작됩니다." : campaign.point_spent > 0 ? "광고를 반려하고 포인트를 환불했습니다." : "광고를 반려했습니다.",
  };
}
