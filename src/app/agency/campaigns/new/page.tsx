import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { PageHeader, LinkButton } from "@/components/ui";
import { NewCampaignForm } from "@/components/forms/new-campaign-form";
import { pointBalance } from "@/lib/agency";
import { campaignCopyValues, categoryOptions } from "@/lib/campaign-form";

export default async function AgencyNewCampaignPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  const user = await requireRole("advertiser");
  const db = getDb();
  const { settings } = db;
  const source = from ? db.ad_campaigns.find((c) => c.id === from && c.advertiser_id === user.id) : undefined;
  const now = Date.now() + 9 * 3600000;
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="광고 등록" description={source ? `“${source.title}” 내용을 복사했습니다. 고칠 부분을 바꾸고 새로 등록하세요. 등록하면 포인트가 새로 차감됩니다.` : "등록하면 광고 금액만큼 포인트가 차감됩니다. 운영팀이 승인하면 회원 모집이 시작됩니다."}
        action={<LinkButton variant="outline" href="/agency/campaigns">내 광고</LinkButton>} />
      <NewCampaignForm
        forAgency
        draftOwner={user.id}
        initial={source ? campaignCopyValues(source, db.campaign_videos ?? []) : undefined}
        categories={categoryOptions(db.categories)}
        agencyBalance={pointBalance(db, user.id)}
        rates={settings.distribution_rates.map((r) => ({ platform: r.platform, payout: r.advertiser_charge }))}
        extraCreationFee={settings.extra_creation_advertiser_charge}
        videoPricingTiers={settings.video_pricing_tiers.map((t) => ({ key: t.key, label: t.label, payout: t.advertiser_charge ?? 0, amount: t.amount, max_seconds: t.max_seconds }))}
        minEndDate={new Date(now).toISOString().slice(0, 10)}
        defaultEndDate={new Date(now + 30 * 86400000).toISOString().slice(0, 10)}
      />
    </div>
  );
}
