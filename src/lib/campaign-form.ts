// 광고 등록 폼의 입력값 모양과, 저장된 광고를 폼 값으로 바꾸는 함수
import type { AdCampaign, CampaignVideo, Category, SocialPlatform } from "./schema";
import { endOfDateMs, kstDate, submissionDeadlineMs } from "./deadlines";

export interface CampaignFormFile { url: string; name: string; type: string; }
export interface CampaignFormVideo { url: string; fileData: string; fileName: string; fileType: string; }

export interface CampaignFormValues {
  brandName: string; industry: string; websiteUrl: string; title: string; description: string;
  type: string; platforms: SocialPlatform[]; deployCount: number; videoProductionCount: number;
  durationTier: string; distributions: Record<string, number>;
  startDate: string; endDate: string; submissionDeadline: string; targetKeywords: string; referenceLinks: string;
  briefProductName: string; briefProductDetail: string;
  briefYoutubeCategory: string; briefInstagramCategory: string; briefTiktokCategory: string; briefFacebookCategory: string;
  briefTone: string; briefStyle: string; briefTargetAudience: string; briefKeyMessages: string; briefAvoid: string; briefHashtags: string;
  creatorMinFollowers: string; creatorGender: string; creatorAgeGroup: string; creatorRequirements: string;
  brandForbiddenWords: string; brandNoCompetitor: boolean; brandNoAdult: boolean; brandNoViolence: boolean; brandNoPolitics: boolean;
  utmLink: string; promoCode: string; kpiGoals: string[];
  attachment: CampaignFormFile | null;
  videos: CampaignFormVideo[];
}

const text = (v: string | null | undefined) => v ?? "";
const dateOnly = (ms: number | null) => (ms === null ? "" : kstDate(ms));

function kpiList(value: string | null | undefined): string[] {
  try {
    const list: unknown = JSON.parse(value || "[]");
    return Array.isArray(list) ? list.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

/** 저장된 광고를 수정 폼에 채울 값으로 바꾼다 */
export function campaignFormValues(c: AdCampaign): CampaignFormValues {
  return {
    brandName: text(c.brand_name), industry: text(c.industry), websiteUrl: text(c.website_url),
    title: c.title, description: text(c.description),
    type: c.campaign_type, platforms: [...c.platforms],
    deployCount: c.distribution_count, videoProductionCount: c.video_production_count ?? 0,
    durationTier: text(c.video_duration_tier), distributions: { ...c.platform_distributions },
    startDate: dateOnly(endOfDateMs(c.start_date)), endDate: dateOnly(endOfDateMs(c.end_date)), submissionDeadline: dateOnly(submissionDeadlineMs(c)),
    targetKeywords: text(c.target_keywords), referenceLinks: text(c.reference_links),
    briefProductName: text(c.brief_product_name), briefProductDetail: text(c.brief_product_detail),
    briefYoutubeCategory: text(c.brief_youtube_category), briefInstagramCategory: text(c.brief_instagram_category),
    briefTiktokCategory: text(c.brief_tiktok_category), briefFacebookCategory: text(c.brief_facebook_category),
    briefTone: text(c.brief_tone), briefStyle: text(c.brief_style), briefTargetAudience: text(c.brief_target_audience),
    briefKeyMessages: text(c.brief_key_messages), briefAvoid: text(c.brief_avoid), briefHashtags: text(c.brief_hashtags),
    creatorMinFollowers: c.creator_min_followers || "none", creatorGender: c.creator_gender || "all", creatorAgeGroup: c.creator_age_group || "all",
    creatorRequirements: text(c.creator_requirements), brandForbiddenWords: text(c.brand_forbidden_words),
    brandNoCompetitor: !!c.brand_no_competitor, brandNoAdult: !!c.brand_no_adult, brandNoViolence: !!c.brand_no_violence, brandNoPolitics: !!c.brand_no_politics,
    utmLink: text(c.utm_link), promoCode: text(c.promo_code), kpiGoals: kpiList(c.kpi_goals),
    attachment: c.attachment_file_data ? { url: c.attachment_file_data, name: c.attachment_file_name || "첨부 파일", type: text(c.attachment_file_type) } : null,
    videos: [],
  };
}

/** 예전 광고를 복사해 새로 등록할 때의 값. 날짜는 새로 고르도록 비우고, 직접 등록했던 배포 영상은 가져온다 */
export function campaignCopyValues(c: AdCampaign, videos: CampaignVideo[]): Partial<CampaignFormValues> {
  const { startDate: _start, endDate: _end, submissionDeadline: _due, distributions, ...rest } = campaignFormValues(c);
  void _start; void _end; void _due;
  const sum = Object.values(distributions).reduce((n, v) => n + v, 0);
  return {
    ...rest,
    // 플랫폼별 건수가 없는 예전 광고는 첫 채널에 모아 두고 사용자가 나눌 수 있게 한다
    distributions: sum === c.distribution_count ? distributions : { [c.platforms[0]]: c.distribution_count },
    videos: videos
      .filter((v) => v.campaign_id === c.id && v.source !== "produced" && !v.clone_of)
      .map((v) => ({ url: text(v.video_url), fileData: text(v.file_data), fileName: text(v.file_name), fileType: text(v.file_type) })),
  };
}

/** 관리자 카테고리 메뉴에서 켜 둔 항목을 채널별 이름 목록으로 */
export function categoryOptions(categories: Category[]): Partial<Record<SocialPlatform, string[]>> {
  const out: Partial<Record<SocialPlatform, string[]>> = {};
  for (const c of [...categories].sort((a, b) => a.sort_order - b.sort_order)) {
    if (c.is_active) (out[c.platform] ??= []).push(c.name);
  }
  return out;
}
