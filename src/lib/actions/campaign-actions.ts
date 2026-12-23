"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, tx } from "../db";
import { isHttpUrl } from "../url";
import { ownedPrivateFileUrl } from "../uploads";
import { requireRole, getCurrentUser } from "../auth";
import { genId } from "../crypto";
import {
  addPointTx,
  addWalletTxOnce,
  audit,
  notifyUser,
} from "../services";
import { advertiserRateSnapshot, computeCampaignCost, creatorRateSnapshot } from "../queries";
import { isAgency, pointBalance } from "../agency";
import { addDays, DEFAULT_SUBMISSION_DAYS, endOfDateMs, kstDate, MAX_SUBMISSION_DAYS, submissionDeadlineMs } from "../deadlines";
import {
  cancelCampaign,
  campaignLinkFor,
  campaignReviewLink,
  decideCampaign,
  isCampaignActive,
  managesCampaign,
  openDispute,
  joinParticipation,
  maybeAutoCompleteCampaign,
  notifyAdmins,
  resolveDispute,
  reviewParticipation,
  settleCampaign,
  submitParticipationWork,
  type ParticipationType,
} from "../campaign-workflow";
import { ALL_SOCIAL_PLATFORMS, type AdCampaign, type CampaignType, type Database, type SocialPlatform } from "../schema";
import type { ActionState } from "@/components/form";

const now = () => new Date().toISOString();


// === 캠페인 등록: 최고관리자는 바로 공개, 대행사는 포인트를 차감하고 승인을 기다린다 ===
const campaignSchema = z.object({
  title: z.string().trim().min(1, "캠페인 제목을 입력하세요.").max(120, "제목은 120자 이하로 입력하세요."),
  description: z.string().trim().max(5000, "설명은 5,000자 이하로 입력하세요.").default(""),
  campaign_type: z.enum([
    "create_and_distribute",
    "distribute_own_video",
    "distribute_existing_video",
    "blog_post", "instagram_post",
    "create_only",
  ]),
  category_id: z.string().optional(),
  distribution_count: z.coerce.number().int().min(0).max(1000, "배포 건수는 1,000건 이하로 입력하세요.").default(0),
  video_production_count: z.coerce.number().int().min(0).max(1000, "영상 제작 건수는 1,000건 이하로 입력하세요.").default(0),
  target_keywords: z.string().optional(),
  reference_links: z.string().optional(),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
  submission_deadline: z.string().optional(),
  uploaded_video_url: z.string().optional(),
  // 파일 첨부
  attachment_file_data: z.string().optional(),
  attachment_file_name: z.string().optional(),
  attachment_file_type: z.string().optional(),
  // 영상 제작 브리프
  brief_product_name: z.string().optional(),
  brief_product_detail: z.string().optional(),
  brief_youtube_category: z.string().optional(),
  brief_instagram_category: z.string().optional(),
  brief_tiktok_category: z.string().optional(),
  brief_tone: z.string().optional(),
  brief_style: z.string().optional(),
  brief_target_audience: z.string().optional(),
  brief_key_messages: z.string().optional(),
  brief_avoid: z.string().optional(),
  brief_hashtags: z.string().optional(),
  // 브랜드 정보
  brand_name: z.string().optional(),
  industry: z.string().optional(),
  website_url: z.string().optional(),
  // 크리에이터 자격
  creator_min_followers: z.string().optional(),
  creator_gender: z.string().optional(),
  creator_age_group: z.string().optional(),
  creator_requirements: z.string().optional(),
  // 브랜드 세이프티
  brand_forbidden_words: z.string().optional(),
  brand_no_competitor: z.coerce.boolean().optional(),
  brand_no_adult: z.coerce.boolean().optional(),
  brand_no_violence: z.coerce.boolean().optional(),
  brand_no_politics: z.coerce.boolean().optional(),
  // 성과 추적
  utm_link: z.string().optional(),
  promo_code: z.string().optional(),
  kpi_goals: z.string().optional(),
  // 약관 동의
  terms_agreed: z.coerce.boolean().optional(),
  brief_facebook_category: z.string().optional(),
  // 영상 길이 구간 (15s|30s|60s|90s)
  video_duration_tier: z.string().optional(),
});

function readCampaignForm(fd: FormData) {
  return campaignSchema.safeParse({
    title: fd.get("title"),
    description: fd.get("description") ?? "",
    campaign_type: fd.get("campaign_type"),
    category_id: fd.get("category_id") || undefined,
    distribution_count: fd.get("distribution_count"),
    video_production_count: fd.get("video_production_count"),
    target_keywords: fd.get("target_keywords") || undefined,
    reference_links: fd.get("reference_links") || undefined,
    start_date: fd.get("start_date") || undefined,
    end_date: fd.get("end_date") || undefined,
    submission_deadline: fd.get("submission_deadline") || undefined,
    uploaded_video_url: fd.get("uploaded_video_url") || undefined,
    attachment_file_data: fd.get("attachment_file_data") || undefined,
    attachment_file_name: fd.get("attachment_file_name") || undefined,
    attachment_file_type: fd.get("attachment_file_type") || undefined,
    brief_product_name: fd.get("brief_product_name") || undefined,
    brief_product_detail: fd.get("brief_product_detail") || undefined,
    brief_youtube_category: fd.get("brief_youtube_category") || undefined,
    brief_instagram_category: fd.get("brief_instagram_category") || undefined,
    brief_tiktok_category: fd.get("brief_tiktok_category") || undefined,
    brief_tone: fd.get("brief_tone") || undefined,
    brief_style: fd.get("brief_style") || undefined,
    brief_target_audience: fd.get("brief_target_audience") || undefined,
    brief_key_messages: fd.get("brief_key_messages") || undefined,
    brief_avoid: fd.get("brief_avoid") || undefined,
    brief_hashtags: fd.get("brief_hashtags") || undefined,
    brand_name: fd.get("brand_name") || undefined,
    industry: fd.get("industry") || undefined,
    website_url: fd.get("website_url") || undefined,
    creator_min_followers: fd.get("creator_min_followers") || undefined,
    creator_gender: fd.get("creator_gender") || undefined,
    creator_age_group: fd.get("creator_age_group") || undefined,
    creator_requirements: fd.get("creator_requirements") || undefined,
    brand_forbidden_words: fd.get("brand_forbidden_words") || undefined,
    brand_no_competitor: fd.get("brand_no_competitor") === "on" || undefined,
    brand_no_adult: fd.get("brand_no_adult") === "on" || undefined,
    brand_no_violence: fd.get("brand_no_violence") === "on" || undefined,
    brand_no_politics: fd.get("brand_no_politics") === "on" || undefined,
    utm_link: fd.get("utm_link") || undefined,
    promo_code: fd.get("promo_code") || undefined,
    kpi_goals: fd.get("kpi_goals") || undefined,
    terms_agreed: fd.get("terms_agreed") === "on" || undefined,
    brief_facebook_category: fd.get("brief_facebook_category") || undefined,
    video_duration_tier: fd.get("video_duration_tier") || undefined,
  });
}

function invalidForm(error: z.ZodError): ActionState {
  const fieldErrors: Record<string, string> = {};
  for (const i of error.issues) fieldErrors[String(i.path[0])] = i.message;
  return { ok: false, message: "입력값을 확인하세요.", fieldErrors };
}

type CampaignForm = z.infer<typeof campaignSchema>;

/** 외부 주소는 http(s) 만 허용 (javascript: 등 차단) */
function linkError(d: CampaignForm): ActionState | null {
  if (d.website_url && !isHttpUrl(d.website_url)) {
    return { ok: false, message: "공식 웹사이트 URL은 http(s):// 로 시작해야 합니다.", fieldErrors: { website_url: "http(s) 주소를 입력하세요." } };
  }
  if (d.utm_link && !isHttpUrl(d.utm_link)) {
    return { ok: false, message: "UTM 링크는 http(s):// 로 시작해야 합니다." };
  }
  return null;
}

/** 모집 기간과 제출 마감일 검사. 비어 있는 제출 마감일은 기본 기간으로 채운다 */
function dateError(d: CampaignForm): ActionState | null {
  // 날짜는 YYYY-MM-DD 형식만 허용 (형식 오류 시 마감 처리가 누락된다)
  for (const [key, value] of [["start_date", d.start_date], ["end_date", d.end_date], ["submission_deadline", d.submission_deadline]] as const) {
    if (value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(new Date(`${value}T00:00:00+09:00`).getTime()))) {
      return { ok: false, message: "날짜 형식이 올바르지 않습니다.", fieldErrors: { [key]: "YYYY-MM-DD 형식으로 입력하세요." } };
    }
  }
  // 자동 마감을 위해 모집 종료일을 필수로 받는다
  if (!d.end_date) {
    return { ok: false, message: "모집 종료일을 선택하세요.", fieldErrors: { end_date: "모집 종료일을 선택하세요." } };
  }
  if (d.start_date && d.start_date > d.end_date) {
    return { ok: false, message: "종료일은 시작일 이후여야 합니다." };
  }
  d.submission_deadline ??= addDays(d.end_date, DEFAULT_SUBMISSION_DAYS);
  if (d.submission_deadline < d.end_date || d.submission_deadline > addDays(d.end_date, MAX_SUBMISSION_DAYS)) {
    const message = `제출 마감일은 모집 종료일부터 ${MAX_SUBMISSION_DAYS}일 안에서 선택하세요.`;
    return { ok: false, message, fieldErrors: { submission_deadline: message } };
  }
  return null;
}

/** 이미 지난 날짜로 등록해 바로 자동 정산되는 것을 막는다 */
function pastEndError(d: CampaignForm): ActionState | null {
  if (d.end_date! >= kstDate(Date.now())) return null;
  return { ok: false, message: "종료일은 오늘 이후로 선택하세요.", fieldErrors: { end_date: "오늘 이후 날짜를 선택하세요." } };
}

export async function createCampaignAction(
  _prev: ActionState,
  fd: FormData
): Promise<ActionState> {
  const user = await requireRole("admin", "advertiser");
  const agency = isAgency(user);
  const platforms = fd.getAll("platforms").map(String) as SocialPlatform[];
  if (platforms.length === 0 || platforms.some((item) => !ALL_SOCIAL_PLATFORMS.includes(item))) {
    return { ok: false, message: "플랫폼을 1개 이상 선택하세요." };
  }
  // 플랫폼별 배포 건수 읽기
  const platformDistributions: Partial<Record<SocialPlatform, number>> = {};
  for (const p of platforms) {
    const val = fd.get(`platform_distribution_${p}`);
    if (val !== null && val !== "") {
      const n = Math.floor(Number(val));
      platformDistributions[p] = Number.isFinite(n) ? Math.max(0, n) : 0;
    }
  }

  const parsed = readCampaignForm(fd);
  if (!parsed.success) return invalidForm(parsed.error);
  const d = parsed.data;
  const ctype = d.campaign_type as CampaignType;
  const postChannel = ctype === "blog_post" ? "blog" : ctype === "instagram_post" ? "instagram" : null;
  if (new Set(platforms).size !== platforms.length || (!["create_only", "create_and_distribute"].includes(ctype) && d.video_production_count) || (ctype === "create_only" && d.distribution_count)) {
    return {ok:false, message:"채널 및 모집 건수를 확인하세요."};
  }
  if (postChannel) {
    if (platforms.length !== 1 || platforms[0] !== postChannel || d.video_production_count || d.uploaded_video_url || d.video_duration_tier) {
      return { ok: false, message: "게시물 배포 유형과 채널 또는 영상 설정이 일치하지 않습니다." };
    }
    platformDistributions[postChannel] = d.distribution_count;
  } else if (platforms.includes("blog")) {
    return { ok: false, message: "블로그는 블로그 배포 유형을 선택하세요." };
  }
  const videoRequired = ctype === "create_and_distribute" || ctype === "create_only";
  const badLink = linkError(d);
  if (badLink) return badLink;
  if (d.uploaded_video_url && !isHttpUrl(d.uploaded_video_url)) {
    return { ok: false, message: "영상 URL은 http(s):// 로 시작해야 합니다." };
  }
  // 영상 길이 구간은 관리자 설정에 존재하고 단가가 정해진 구간만 허용 (custom 등 0원 구간 차단)
  if (videoRequired) {
    const tierKey = d.video_duration_tier ?? "";
    const tier = (getDb().settings.video_pricing_tiers ?? []).find((t) => t.key === tierKey);
    if (!tier || tier.max_seconds === null || tier.max_seconds === undefined || !(tier.amount > 0)) {
      return { ok: false, message: "영상 길이 구간을 선택하세요." };
    }
  }
  if (!d.terms_agreed) return { ok: false, message: "캠페인 등록 약관에 동의해야 합니다." };
  const badDate = dateError(d) ?? pastEndError(d);
  if (badDate) return badDate;
  if (ctype === "create_only" && d.video_production_count < 1) {
    return { ok: false, message: "영상 제작 건수를 1건 이상 입력하세요." };
  }
  if (ctype !== "create_only" && d.distribution_count < 1) {
    return { ok: false, message: "배포 건수를 1건 이상 입력하세요." };
  }
  if (ctype === "create_and_distribute" && d.video_production_count < 1) {
    return { ok: false, message: "영상 제작 건수를 1건 이상 입력하세요." };
  }
  // 단순 제작(배포 없음)은 플랫폼별 배포 건수를 무시한다
  if (ctype === "create_only") for (const key of Object.keys(platformDistributions)) delete platformDistributions[key as SocialPlatform];
  const platformCountSum = Object.values(platformDistributions).reduce((sum, value) => sum + (value ?? 0), 0);
  if (platformCountSum > 0 && platformCountSum !== d.distribution_count) {
    return { ok: false, message: "플랫폼별 배포 건수 합계가 전체 배포 건수와 같아야 합니다." };
  }

  // 직접 등록한 영상(1~N개) 수집 — distribute_own_video / distribute_existing_video
  // 폼에서 pool_video_count + pool_video_{i}_(url|file_data|file_name|file_type) 전송
  type PoolVideoInput = { url: string; file_data: string; file_name: string; file_type: string };
  const poolVideos: PoolVideoInput[] = [];
  if (ctype === "distribute_own_video" || ctype === "distribute_existing_video") {
    // 영상 개수는 배포 건수(최대 50개) 이내로 제한 — 조작된 큰 값(Infinity 등)으로 서버가 멈추는 것 방지
    const rawCnt = Math.floor(Number(fd.get("pool_video_count") ?? 0));
    const cnt = Math.min(Number.isFinite(rawCnt) ? Math.max(0, rawCnt) : 0, Math.max(1, d.distribution_count), 50);
    for (let i = 0; i < cnt; i++) {
      const url = String(fd.get(`pool_video_${i}_url`) ?? "").trim();
      const fileData = String(fd.get(`pool_video_${i}_file_data`) ?? "").trim();
      const fileName = String(fd.get(`pool_video_${i}_file_name`) ?? "").trim();
      const fileType = String(fd.get(`pool_video_${i}_file_type`) ?? "").trim();
      if (url && !isHttpUrl(url)) {
        return { ok: false, message: `배포 영상 ${i + 1}의 URL은 http(s):// 로 시작해야 합니다.` };
      }
      if (url || fileData) poolVideos.push({ url, file_data: fileData, file_name: fileName, file_type: fileType });
    }
    // 레거시 단일 입력 폴백 (uploaded_video_url) — 멀티 입력이 없을 때만
    if (poolVideos.length === 0 && d.uploaded_video_url) {
      poolVideos.push({ url: d.uploaded_video_url, file_data: "", file_name: "", file_type: "" });
    }
    // 배포 건수(N)를 초과하는 영상은 잘라낸다 (영상은 1~N개)
    if (d.distribution_count > 0 && poolVideos.length > d.distribution_count) {
      poolVideos.length = d.distribution_count;
    }
    if (poolVideos.length === 0) {
      return { ok: false, message: "배포할 영상 URL 또는 파일을 1개 이상 등록하세요." };
    }
  }

  let outcome: ActionState = { ok: false };
  tx((db) => {
    // 첨부 파일·배포 영상 파일은 본인이 업로드한 비공개 파일 주소(/api/files/<id>)만 허용 (Base64·남의 파일 차단)
    const attachment = ownedPrivateFileUrl(db, user.id, d.attachment_file_data);
    if (attachment === false) {
      outcome = { ok: false, message: "첨부 파일을 다시 업로드해 주세요." };
      return;
    }
    for (const pv of poolVideos) {
      const owned = ownedPrivateFileUrl(db, user.id, pv.file_data);
      if (owned === false) {
        outcome = { ok: false, message: "배포 영상 파일을 다시 업로드해 주세요." };
        return;
      }
      pv.file_data = owned ?? "";
    }
    d.attachment_file_data = attachment ?? undefined;
    if (!attachment) { d.attachment_file_name = undefined; d.attachment_file_type = undefined; }
    // 관리자 등록: 회원에게 지급할 예상 총액만 기록한다. 지갑이나 포인트에 거래를 만들지 않는다.
    const rates = creatorRateSnapshot(db, d.video_duration_tier ?? null);
    const perChannel = platforms.map(p => rates.deploy_payouts[p] ?? 0);
    const estimatedDeploy = platformCountSum > 0
      ? platforms.reduce((sum, p) => sum + (platformDistributions[p] ?? 0) * (rates.deploy_payouts[p] ?? 0), 0)
      : Math.round(perChannel.reduce((sum,x)=>sum+x,0) / platforms.length) * d.distribution_count;
    let cost = estimatedDeploy + rates.video_payout * d.video_production_count;
    if (agency) {
      // 대행사 등록: 서버 단가로 금액을 다시 계산하고 등록과 같은 저장 단계에서 포인트를 차감한다
      cost = computeCampaignCost(db, {
        campaign_type: ctype,
        platforms,
        distribution_count: d.distribution_count,
        platform_distributions: platformDistributions,
        video_production_count: d.video_production_count,
        video_duration_tier: d.video_duration_tier ?? null,
      }).total;
      if (!Number.isSafeInteger(cost) || cost <= 0) {
        outcome = { ok: false, message: "광고 단가가 아직 정해지지 않았습니다. 고객센터로 문의해 주세요." };
        return;
      }
      if (Number(fd.get("expected_cost")) !== cost) {
        outcome = { ok: false, message: `등록 금액이 ${cost.toLocaleString("ko-KR")}P로 바뀌었습니다. 금액을 확인한 뒤 다시 등록해 주세요.` };
        return;
      }
      const balance = pointBalance(db, user.id);
      if (balance < cost) {
        outcome = { ok: false, message: `포인트가 ${(cost - balance).toLocaleString("ko-KR")}P 부족합니다. 충전한 뒤 다시 등록해 주세요.` };
        return;
      }
    }
    const campaign: AdCampaign = {
      id: genId(),
      advertiser_id: user.id,
      title: d.title,
      description: d.description ?? "",
      campaign_type: ctype,
      platforms,
      category_id: d.category_id ?? null,
      video_required: videoRequired,
      uploaded_video_url: d.uploaded_video_url ?? null,
      distribution_count: d.distribution_count,
      target_keywords: d.target_keywords ?? null,
      reference_links: d.reference_links ?? null,
      start_date: d.start_date ?? null,
      end_date: d.end_date ?? null,
      submission_deadline: d.submission_deadline ?? null,
      total_cost: cost,
      point_spent: agency ? cost : 0,
      status: agency ? "admin_review" : "recruiting",
      admin_memo: null,
      created_at: now(),
      updated_at: now(),
      approved_at: agency ? null : now(),
      published_at: agency ? null : now(),
      brief_product_name: d.brief_product_name ?? null,
      brief_product_detail: d.brief_product_detail ?? null,
      brief_youtube_category: d.brief_youtube_category ?? null,
      brief_instagram_category: d.brief_instagram_category ?? null,
      brief_tiktok_category: d.brief_tiktok_category ?? null,
      brief_tone: d.brief_tone ?? null,
      brief_style: d.brief_style ?? null,
      brief_target_audience: d.brief_target_audience ?? null,
      brief_key_messages: d.brief_key_messages ?? null,
      brief_avoid: d.brief_avoid ?? null,
      brief_hashtags: d.brief_hashtags ?? null,
      attachment_file_data: d.attachment_file_data ?? null,
      attachment_file_name: d.attachment_file_name ?? null,
      attachment_file_type: d.attachment_file_type ?? null,
      platform_distributions: Object.keys(platformDistributions).length > 0 ? platformDistributions : undefined,
      brand_name: d.brand_name ?? null,
      creator_rate_snapshot: rates,
      advertiser_rate_snapshot: advertiserRateSnapshot(db, d.video_duration_tier ?? null),
      industry: d.industry ?? null,
      website_url: d.website_url ?? null,
      creator_min_followers: d.creator_min_followers ?? null,
      creator_gender: d.creator_gender ?? null,
      creator_age_group: d.creator_age_group ?? null,
      creator_requirements: d.creator_requirements ?? null,
      brand_forbidden_words: d.brand_forbidden_words ?? null,
      brand_no_competitor: d.brand_no_competitor ?? false,
      brand_no_adult: d.brand_no_adult ?? false,
      brand_no_violence: d.brand_no_violence ?? false,
      brand_no_politics: d.brand_no_politics ?? false,
      utm_link: d.utm_link ?? null,
      promo_code: d.promo_code ?? null,
      kpi_goals: d.kpi_goals ?? null,
      terms_agreed: d.terms_agreed ?? false,
      brief_facebook_category: d.brief_facebook_category ?? null,
      video_production_count: d.video_production_count ?? 0,
      video_duration_tier: d.video_duration_tier ?? null,
    };
    db.ad_campaigns.push(campaign);
    if (agency) {
      addPointTx(db, { advertiserId: user.id, type: "spend", amount: -cost, campaignId: campaign.id, memo: `광고 등록: ${campaign.title}` });
      notifyAdmins(db, {
        title: "새 광고가 승인을 기다립니다",
        message: `${user.name} · ${campaign.title} · ${cost.toLocaleString("ko-KR")}P`,
        link: campaignReviewLink(campaign.id),
      });
    }

    // 직접 등록한 영상을 배포 풀(campaign_videos)에 생성 (1인 1영상 배타 분배 대상)
    if (poolVideos.length > 0) {
      if (!db.campaign_videos) db.campaign_videos = [];
      for (const pv of poolVideos) {
        db.campaign_videos.push({
          id: genId(),
          campaign_id: campaign.id,
          source: "advertiser_uploaded",
          title: null,
          video_url: pv.url || null,
          file_data: pv.file_data || null,
          file_name: pv.file_name || null,
          file_type: pv.file_type || null,
          source_participation_id: null,
          produced_by_creator_id: null,
          status: "unassigned",
          assigned_creator_id: null,
          assigned_participation_id: null,
          assigned_at: null,
          downloaded_at: null,
          distributed_at: null,
          created_at: now(),
          updated_at: now(),
        });
      }
    }

    audit(db, { actorId: user.id, action: "create_campaign", targetTable: "ad_campaigns", targetId: campaign.id });
    outcome = { ok: true, message: agency ? "광고를 등록했습니다." : "캠페인이 공개되었습니다." };
  });

  if (outcome.ok) {
    revalidatePath("/", "layout");
    if (agency) redirect("/agency/campaigns?notice=" + encodeURIComponent("광고를 등록하고 포인트를 차감했습니다. 승인되면 회원 모집이 시작됩니다."));
    redirect("/admin/campaigns?tab=active&notice=" + encodeURIComponent("캠페인을 공개했습니다."));
  }
  return outcome;
}

// === 등록한 광고 내용 수정 ==============================================
// 금액이 달라지는 유형·채널·건수·영상 길이와 첨부 파일은 바꿀 수 없다.
// 대행사는 승인 전까지만, 최고관리자는 모집·진행 중에도 고칠 수 있다.
function editBlock(actor: Parameters<typeof managesCampaign>[0], campaign: AdCampaign | undefined): string | null {
  if (!campaign || !managesCampaign(actor, campaign)) return "광고를 찾을 수 없습니다.";
  if (campaign.status === "admin_review") return null;
  if (actor.role !== "admin") return "승인된 광고는 직접 수정할 수 없습니다. 바꿀 내용이 있으면 문의해 주세요.";
  return isCampaignActive(campaign) ? null : "종료된 광고는 수정할 수 없습니다.";
}

export async function updateCampaignAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireRole("admin", "advertiser");
  const id = String(fd.get("id") || "");
  const parsed = readCampaignForm(fd);
  if (!parsed.success) return invalidForm(parsed.error);
  const d = parsed.data;
  const invalid = linkError(d) ?? dateError(d);
  if (invalid) return invalid;

  const result = tx<ActionState>((db) => {
    const c = db.ad_campaigns.find((x) => x.id === id);
    const blocked = editBlock(user, c);
    if (blocked || !c) return { ok: false, message: blocked ?? "광고를 찾을 수 없습니다." };
    const active = isCampaignActive(c);
    // 이미 지난 종료일을 그대로 두는 것은 허용하고, 새 날짜는 오늘 이후만 받는다
    if (!(active && c.end_date && kstDate(endOfDateMs(c.end_date)!) === d.end_date)) {
      const past = pastEndError(d);
      if (past) return past;
    }
    // 작업 중인 회원의 제출 기한이 줄어들면 안 된다
    const before = submissionDeadlineMs(c);
    if (active && before !== null && endOfDateMs(d.submission_deadline)! < before && kstDate(before) !== d.submission_deadline) {
      return { ok: false, message: `진행 중인 광고의 제출 마감일은 ${kstDate(before)}보다 앞당길 수 없습니다.` };
    }
    const old = { title: c.title, end_date: c.end_date, submission_deadline: c.submission_deadline ?? null };
    Object.assign(c, {
      title: d.title,
      description: d.description,
      target_keywords: d.target_keywords ?? null,
      reference_links: d.reference_links ?? null,
      // 모집이 시작된 광고의 시작일은 바꾸지 않는다
      ...(active ? {} : { start_date: d.start_date ?? null }),
      end_date: d.end_date!,
      submission_deadline: d.submission_deadline!,
      brief_product_name: d.brief_product_name ?? null,
      brief_product_detail: d.brief_product_detail ?? null,
      brief_youtube_category: d.brief_youtube_category ?? null,
      brief_instagram_category: d.brief_instagram_category ?? null,
      brief_tiktok_category: d.brief_tiktok_category ?? null,
      brief_facebook_category: d.brief_facebook_category ?? null,
      brief_tone: d.brief_tone ?? null,
      brief_style: d.brief_style ?? null,
      brief_target_audience: d.brief_target_audience ?? null,
      brief_key_messages: d.brief_key_messages ?? null,
      brief_avoid: d.brief_avoid ?? null,
      brief_hashtags: d.brief_hashtags ?? null,
      brand_name: d.brand_name ?? null,
      industry: d.industry ?? null,
      website_url: d.website_url ?? null,
      creator_min_followers: d.creator_min_followers ?? null,
      creator_gender: d.creator_gender ?? null,
      creator_age_group: d.creator_age_group ?? null,
      creator_requirements: d.creator_requirements ?? null,
      brand_forbidden_words: d.brand_forbidden_words ?? null,
      brand_no_competitor: d.brand_no_competitor ?? false,
      brand_no_adult: d.brand_no_adult ?? false,
      brand_no_violence: d.brand_no_violence ?? false,
      brand_no_politics: d.brand_no_politics ?? false,
      utm_link: d.utm_link ?? null,
      promo_code: d.promo_code ?? null,
      kpi_goals: d.kpi_goals ?? null,
      expired_review_notified_at: null,
      updated_at: now(),
    } satisfies Partial<AdCampaign>);
    notifyCampaignEdited(db, user.id, c);
    audit(db, { actorId: user.id, action: "update_campaign", targetTable: "ad_campaigns", targetId: c.id, before: old, after: { title: c.title, end_date: c.end_date, submission_deadline: c.submission_deadline } });
    return { ok: true, message: "변경 내용을 저장했습니다." };
  });
  if (!result.ok) return result;
  revalidatePath("/", "layout");
  const notice = "notice=" + encodeURIComponent(result.message!);
  redirect(user.role === "admin" ? `/admin/campaigns?tab=all&${notice}#job-${id}` : `${agencyCampaignPath(id)}?${notice}`);
}

/** 광고를 등록한 대행사와 진행 중인 회원에게 내용이 바뀌었다고 알린다 */
function notifyCampaignEdited(db: Database, actorId: string, c: AdCampaign): void {
  if (c.advertiser_id !== actorId && isAgency(db.profiles.find((p) => p.id === c.advertiser_id))) {
    notifyUser(db, { recipientId: c.advertiser_id, title: "운영팀이 광고 내용을 수정했습니다", message: c.title, link: campaignLinkFor(db, c.advertiser_id, c.id) });
  }
  const working = (db.campaign_participations ?? []).filter((p) => p.campaign_id === c.id && ["applied", "accepted", "video_rejected", "deploy_rejected"].includes(p.status));
  for (const creatorId of new Set(working.map((p) => p.creator_id))) {
    notifyUser(db, { recipientId: creatorId, title: "참여 중인 캠페인 내용이 바뀌었습니다", message: `${c.title} · 작업 가이드와 제출 마감일을 다시 확인해 주세요.`, link: "/creator/campaigns" });
  }
}

// === ADMIN: 대행사 광고 승인(모집 시작)/반려(전액 환불) ====================
export async function reviewCampaignAction(fd: FormData): Promise<void> {
  const user = await requireRole("admin");
  const id = String(fd.get("id") || "");
  const decision = String(fd.get("decision") || "");
  if (decision !== "publish" && decision !== "reject") return;
  const result = tx((db) => decideCampaign(db, user, id, decision, String(fd.get("admin_memo") || "")));
  revalidatePath("/", "layout");
  redirect(`/admin/campaigns?tab=review&${noticeQuery(result)}${result.ok ? "" : `#job-${id}`}`);
}

// === ADMIN/ADVERTISER: 증빙 승인 -> CREATOR 수익 정산 =================
export async function reviewCampaignProofAction(fd: FormData): Promise<void> {
  const user = await getCurrentUser();
  // 가입비 미결제(pending) 등 비활성 계정은 사용할 수 없음
  if (!user || user.status !== "active" || user.role !== "admin") return;
  const deliveryId = String(fd.get("delivery_id") || "");
  const decision = String(fd.get("decision") || ""); // approve | reject
  tx((db) => {
    const del = db.campaign_deliveries.find((d) => d.id === deliveryId);
    if (!del || del.status !== "submitted") return;
    const c = db.ad_campaigns.find((x) => x.id === del.campaign_id);
    if (!c) return;

    if (decision === "approve") {
      // 신규 참여 흐름으로 같은 캠페인 배포 수익을 이미 받았거나 검토 중이면 이중 지급 방지
      const newFlow = (db.campaign_participations ?? []).some(
        (p) => p.campaign_id === c.id && p.creator_id === del.creator_id && (p.participation_type ?? "deploy") === "deploy" &&
          !["cancelled", "application_rejected"].includes(p.status)
      );
      if (newFlow) return;
      const rate = db.settings.distribution_rates.find((r) => r.platform === del.platform);
      const reward =
        (rate?.creator_payout ?? 0) + (c.video_required ? db.settings.extra_creation_creator_payout : 0);
      del.status = "approved";
      del.reward_amount = reward;
      del.updated_at = now();
      addWalletTxOnce(db, {
        userId: del.creator_id,
        type: "campaign_reward",
        amount: reward,
        status: "available",
        relatedTable: "campaign_deliveries",
        relatedId: del.id,
        memo: `캠페인 배포 수익: ${c.title}`,
      });
      audit(db, { actorId: user.id, action: "approve_proof", targetTable: "campaign_deliveries", targetId: del.id });
      maybeAutoCompleteCampaign(db, c, user.id);
    } else {
      del.status = "rejected";
      del.updated_at = now();
    }
  });
  revalidatePath("/");
  revalidatePath("/admin/campaigns");
}

// === ADMIN: 캠페인 완료(정산) 처리 — 완료분만 소진, 미집행분 환불 =====
export async function completeCampaignAction(fd: FormData): Promise<void> {
  const user = await requireRole("admin");
  const id = String(fd.get("id") || "");
  const result = tx((db) => settleCampaign(db, user.id, id));
  revalidatePath("/admin/campaigns");
  revalidatePath("/");
  redirect(`/admin/campaigns?${noticeQuery(result)}`);
}

// === 대행사: 본인 광고 취소(전액 환불). 제출·완료된 작업이 있으면 취소할 수 없다 ===
export async function agencyCancelCampaignAction(fd: FormData): Promise<void> {
  const user = await requireRole("advertiser");
  const id = String(fd.get("id") || "");
  const result = tx((db) => cancelCampaign(db, user, id));
  revalidatePath("/", "layout");
  redirect(`${agencyCampaignPath(id)}?${noticeQuery(result)}`);
}

// === ADMIN: 캠페인 취소(전액 환불) ======================================
export async function adminCancelCampaignAction(fd: FormData): Promise<void> {
  const user = await requireRole("admin");
  const id = String(fd.get("id") || "");
  const result = tx((db) => cancelCampaign(db, user, id));
  revalidatePath("/admin/campaigns");
  revalidatePath("/");
  redirect(`/admin/campaigns?${noticeQuery(result)}`);
}

function agencyCampaignPath(id: string): string {
  return `/agency/campaigns/${encodeURIComponent(id)}`;
}

function noticeQuery(result: { ok: boolean; message?: string; error?: string }): string {
  const text = result.ok ? result.message ?? "처리되었습니다." : result.error ?? "처리하지 못했습니다.";
  return new URLSearchParams({ notice: text, tone: result.ok ? "ok" : "error" }).toString();
}

// === CREATOR: 참여 신청 (participation_type 포함) =======================
export async function joinParticipationAction(fd: FormData): Promise<ActionState> {
  const user = await requireRole("creator");
  const campaignId = String(fd.get("campaign_id") || "");
  const participationType = String(fd.get("participation_type") || "deploy") as ParticipationType;
  const platform = fd.get("platform") ? String(fd.get("platform")) : null;
  const result = tx((db) => joinParticipation(db, user, campaignId, participationType, platform));
  revalidatePath("/creator/campaigns");
  return result.ok ? { ok: true, message: result.message } : { ok: false, message: result.error };
}

// === ADVERTISER/ADMIN: 참여 다단계 승인/반려 ============================
export async function reviewParticipationAction(fd: FormData): Promise<void> {
  const user = await requireRole("admin", "advertiser");
  const participationId = String(fd.get("participation_id") || "");
  const decision = String(fd.get("decision") || ""); // approve | reject
  const reason = String(fd.get("reason") || "");
  // 화면을 띄운 사이 상태가 바뀌었으면(예: 선발 취소를 누르기 직전 크리에이터가 제출) 처리하지 않는다
  const expectedStatus = String(fd.get("expected_status") || "");
  if (decision !== "approve" && decision !== "reject") return;
  let campaignId = "";
  const result = tx((db) => {
    const p = (db.campaign_participations ?? []).find((x) => x.id === participationId);
    if (!p) return { ok: false as const, status: 404, error: "참여 기록을 찾을 수 없습니다." };
    campaignId = p.campaign_id;
    if (expectedStatus && p.status !== expectedStatus) {
      return { ok: false as const, status: 409, error: "그 사이 참여 상태가 바뀌었습니다. 화면을 새로 고친 뒤 다시 처리해 주세요." };
    }
    return reviewParticipation(db, user, p, decision, reason);
  });
  revalidatePath("/");
  revalidatePath("/admin/campaigns");
  revalidatePath("/creator/campaigns");
  // 처리 결과(성공/실패 사유)를 화면에 보여주기 위해 쿼리로 전달
  if (user.role === "advertiser") redirect(`${campaignId ? agencyCampaignPath(campaignId) : "/agency/campaigns"}?${noticeQuery(result)}`);
  redirect(`/admin/campaigns?${noticeQuery(result)}`);
}

export async function resolveParticipationDisputeAction(fd: FormData): Promise<void> {
  const admin = await requireRole("admin");
  const participationId = String(fd.get("participation_id") || "");
  const decision = String(fd.get("decision") || "") as "restore" | "complete" | "cancel";
  const result = tx((db) => {
    const participation = (db.campaign_participations ?? []).find((item) => item.id === participationId);
    if (!participation) return { ok: false as const, status: 404, error: "처리할 분쟁을 찾을 수 없습니다." };
    return resolveDispute(db, admin, participation, decision, String(fd.get("memo") || ""));
  });
  revalidatePath("/admin/campaigns");
  redirect(`/admin/campaigns?${noticeQuery(result)}`);
}

export async function submitParticipationWorkAction(fd: FormData): Promise<ActionState> {
  const user = await requireRole("creator");
  const participationId = String(fd.get("participation_id") || "");
  const deployLink = String(fd.get("deploy_link") || "");
  const videoUrl = String(fd.get("video_url") || "");
  const note = String(fd.get("note") || "");
  const result = tx((db) => {
    const p = (db.campaign_participations ?? []).find((x) => x.id === participationId && x.creator_id === user.id);
    if (!p) return { ok: false as const, status: 404, error: "참여 기록을 찾을 수 없습니다." };
    const url = (p.participation_type ?? "deploy") === "deploy" ? deployLink : videoUrl;
    return submitParticipationWork(db, user, p, { url, note });
  });
  revalidatePath("/creator/campaigns");
  return result.ok ? { ok: true, message: result.message } : { ok: false, message: result.error };
}

// === ADVERTISER: 참여 건 분쟁 신청 (광고주 캠페인 상세 화면) =================
export async function openDisputeAction(fd: FormData): Promise<void> {
  const user = await requireRole("admin", "advertiser");
  const participationId = String(fd.get("participation_id") || "");
  const reason = String(fd.get("reason") || "");
  let campaignId = "";
  const result = tx((db) => {
    const participation = (db.campaign_participations ?? []).find((item) => item.id === participationId);
    if (!participation) return { ok: false as const, status: 404, error: "참여 기록을 찾을 수 없습니다." };
    campaignId = participation.campaign_id;
    return openDispute(db, user, participation, reason);
  });
  revalidatePath("/admin/campaigns");
  if (user.role === "advertiser") redirect(`${campaignId ? agencyCampaignPath(campaignId) : "/agency/campaigns"}?${noticeQuery(result)}`);
  redirect(`/admin/campaigns?${noticeQuery(result)}`);
}
