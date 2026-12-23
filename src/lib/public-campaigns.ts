import type { Database } from "./schema";
import { campaignAcceptsType, isBeforeStart, isPastDeadline } from "./campaign-workflow";
import { participationCapacity } from "./campaign-eligibility";
import { formatDateKo } from "./date";
import { isDistributionUnlocked } from "./distribution";
import { creatorDeployPayout, creatorVideoPayout } from "./queries";

const covers = new Set(["matcha", "serum", "burger", "sneaker", "audio", "lip", "orange", "canvas", "puppy"]);

export function campaignCover(key: string | null | undefined, creation: boolean) {
  if (key && covers.has(key)) return `/images/clips/${key}.webp`;
  return creation ? "/images/site-presets/banner-first-shoot.jpg" : "/images/site-presets/banner-mobile-studio.jpg";
}

// 홈에는 공개 모집에 필요한 항목만 전송한다. 원본 영상, 담당자, 첨부와 내부 메모는 제외한다.
export function publicCampaigns(db: Database) {
  const now = Date.now();
  const day = (ms: number) => Math.floor((ms + 9 * 3600000) / 86400000);
  return db.ad_campaigns.flatMap(c => {
    if (!["published", "recruiting", "in_progress"].includes(c.status) || isPastDeadline(c.end_date, now)) return [];
    const creation = campaignAcceptsType(c, "video_production") && !participationCapacity(db, c, "video_production").full;
    const deploy = campaignAcceptsType(c, "deploy") && isDistributionUnlocked(db, c) && !participationCapacity(db, c, "deploy").full;
    if (!creation && !deploy) return [];
    const closing = Date.parse(c.end_date ?? "");
    const cover = campaignCover(c.cover_key, creation);
    return [{
      type: c.campaign_type, id: c.id, title: c.title, brand: c.brand_name || "애드픽업", industry: c.industry || "브랜드",
      cover, platforms: c.platforms, days: Number.isFinite(closing) ? day(closing) - day(now) : null,
      videoPay: creation ? creatorVideoPayout(db, c.video_duration_tier, c) : null,
      deployPay: deploy ? creatorDeployPayout(db, c.platforms, c) : null,
      opensOn: isBeforeStart(c.start_date, now) ? formatDateKo(c.start_date!, { month: "long", day: "numeric" }) : null,
      published: c.published_at || c.created_at,
    }];
  }).sort((a,b) => b.published.localeCompare(a.published));
}

export type CampaignCard = ReturnType<typeof publicCampaigns>[number];
