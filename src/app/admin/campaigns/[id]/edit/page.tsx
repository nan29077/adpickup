import { notFound, redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { PageHeader, LinkButton } from "@/components/ui";
import { NewCampaignForm } from "@/components/forms/new-campaign-form";
import { campaignFormValues, categoryOptions } from "@/lib/campaign-form";
import { isCampaignActive } from "@/lib/campaign-workflow";
import { kstDate } from "@/lib/deadlines";

export default async function AdminEditCampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdmin();
  const db = getDb();
  const campaign = db.ad_campaigns.find((c) => c.id === id);
  if (!campaign) notFound();
  const published = isCampaignActive(campaign);
  if (!published && campaign.status !== "admin_review") {
    redirect(`/admin/campaigns?${new URLSearchParams({ tab: "all", notice: "종료된 캠페인은 수정할 수 없습니다.", tone: "error" })}`);
  }
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="캠페인 내용 수정"
        description={published ? "저장하면 회원 화면에 바로 반영되고, 참여 중인 회원에게 알림을 보냅니다." : "승인 전에 내용을 고칠 수 있습니다. 대행사에게 수정 알림을 보냅니다."}
        action={<LinkButton variant="outline" href={`/admin/campaigns?tab=all#job-${id}`}>돌아가기</LinkButton>} />
      <NewCampaignForm editId={id} published={published} initial={campaignFormValues(campaign)} categories={categoryOptions(db.categories)}
        rates={[]} extraCreationFee={0} minEndDate={kstDate(Date.now())} />
    </div>
  );
}
