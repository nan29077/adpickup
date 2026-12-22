import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isProMember } from "@/lib/membership";
import { PageHeader, LinkButton } from "@/components/ui";
import { AdminRequestForm } from "@/components/forms/admin-request-form";

export const dynamic = "force-dynamic";

export default async function NewRequestPage() {
  await requireAdmin();
  const db = getDb();
  const members = db.profiles
    .filter((p) => p.role === "creator" && p.status === "active" && isProMember(db, p))
    .map((p) => ({ id: p.id, name: p.nickname ? `${p.nickname} (${p.name})` : p.name }))
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
  // 날짜 기준은 한국 시간
  const now = Date.now() + 9 * 3600000;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="영상 제작 의뢰 등록"
        description="등록하면 결제 없이 바로 모집이 시작됩니다."
        action={<LinkButton variant="outline" href="/admin/requests">목록으로</LinkButton>}
      />
      <AdminRequestForm
        members={members}
        minDueDate={new Date(now).toISOString().slice(0, 10)}
        defaultDueDate={new Date(now + 14 * 86400000).toISOString().slice(0, 10)}
      />
    </div>
  );
}
