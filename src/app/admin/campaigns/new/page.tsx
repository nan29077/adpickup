import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { PageHeader, LinkButton } from "@/components/ui";
import { NewCampaignForm } from "@/components/forms/new-campaign-form";

export default async function NewCampaignPage() {
  await requireAdmin();
  const { settings } = getDb();
  const now = Date.now() + 9 * 3600000;
  return <div className="mx-auto max-w-4xl">
    <PageHeader title="일거리 등록" description="등록하면 회원에게 바로 공개됩니다. 참여자 선발과 작업 검수는 일거리 관리에서 진행하세요."
      action={<LinkButton variant="outline" href="/admin/campaigns">목록으로</LinkButton>}/>
    <NewCampaignForm rates={settings.distribution_rates.map(r=>({platform:r.platform,payout:r.creator_payout}))}
      extraCreationFee={settings.extra_creation_creator_payout}
      videoPricingTiers={settings.video_pricing_tiers.map(t=>({key:t.key,label:t.label,payout:t.amount,amount:t.amount,max_seconds:t.max_seconds}))}
      minEndDate={new Date(now).toISOString().slice(0,10)} defaultEndDate={new Date(now+30*86400000).toISOString().slice(0,10)}/>
  </div>;
}
