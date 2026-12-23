import { deployablePlatforms, platformTargets } from "./campaign-eligibility";
import { creatorDeployPayout } from "./queries";
import type { AdCampaign, Database, SocialPlatform } from "./schema";

/** 회원이 지금 배포할 수 있는 채널과 채널별 수익. 채널별 건수가 없는 캠페인은 평균 단가로 지급한다 */
export function deployOptions(db: Database, creatorId: string, campaign: AdCampaign): { platform: SocialPlatform; reward: number }[] {
  const perPlatform = platformTargets(campaign) !== null;
  return deployablePlatforms(db, creatorId, campaign).map((platform) => ({
    platform,
    reward: creatorDeployPayout(db, perPlatform ? [platform] : campaign.platforms, campaign),
  }));
}
