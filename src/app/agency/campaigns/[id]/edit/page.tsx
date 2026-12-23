import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { PageHeader, LinkButton } from "@/components/ui";
import { NewCampaignForm } from "@/components/forms/new-campaign-form";
import { campaignFormValues, categoryOptions } from "@/lib/campaign-form";
import { kstDate } from "@/lib/deadlines";

export default async function AgencyEditCampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireRole("advertiser");
  const db = getDb();
  const campaign = db.ad_campaigns.find((c) => c.id === id && c.advertiser_id === user.id);
  if (!campaign) notFound();
  // 승인된 뒤에는 회원이 보고 신청한 내용이므로 대행사가 바꿀 수 없다
  if (campaign.status !== "admin_review") {
    redirect(`/agency/campaigns/${id}?${new URLSearchParams({ notice: "승인 대기 중인 광고만 수정할 수 있습니다.", tone: "error" })}`);
  }
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="광고 내용 수정" description="승인되기 전까지 내용을 고칠 수 있습니다. 차감된 포인트는 바뀌지 않습니다."
        action={<LinkButton variant="outline" href={`/agency/campaigns/${id}`}>돌아가기</LinkButton>} />
      <NewCampaignForm forAgency editId={id} initial={campaignFormValues(campaign)} categories={categoryOptions(db.categories)}
        rates={[]} extraCreationFee={0} minEndDate={kstDate(Date.now())} />
    </div>
  );
}
