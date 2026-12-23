import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { CreatorRequestsUI } from "@/components/requests/creator-requests-ui";
import { ProOnlyNotice } from "@/components/membership/pro-only-notice";
import { isPastDeadline } from "@/lib/campaign-workflow";
import { isProMember } from "@/lib/membership";

export const dynamic = "force-dynamic";

export default async function CreatorRequestsPage() {
  const user = await requireRole("creator");
  const db = getDb();

  const myApplied = db.custom_video_applications.filter((a) => a.creator_id === user.id && a.status !== "cancelled");
  // 모집 중인 의뢰 (본인이 낸 의뢰 제외). 이미 신청한 의뢰는 마감일이 지나도 "신청 완료" 상태로 함께 보여 준다.
  const openRequests = db.custom_video_requests.filter(
    (r) =>
      r.status === "open" &&
      r.buyer_id !== user.id &&
      (r.is_public || r.designated_creator_id === user.id) &&
      (!isPastDeadline(r.deadline ?? r.due_date) || myApplied.some((a) => a.request_id === r.id))
  );

  const myWork = db.custom_video_requests.filter((r) => r.assigned_creator_id === user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="영상 제작 의뢰"
        description="공개 의뢰에 참여하고, 내 작업 결과물을 제출하세요."
      />
      {!isProMember(db, user) && (
        <ProOnlyNotice feature="영상 제작 의뢰 참여" signupFee={db.settings.fees.creator.signup_fee_amount} compact />
      )}
      <CreatorRequestsUI
        openRequests={openRequests}
        myWork={myWork}
        myApplied={myApplied}
        userId={user.id}
        canAct={isProMember(db, user)}
      />
    </div>
  );
}
