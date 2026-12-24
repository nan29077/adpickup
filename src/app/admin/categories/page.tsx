import { getDb } from "@/lib/db";
import { Card, PageHeader, Field, Input, Select, Badge } from "@/components/ui";
import { SubmitButton } from "@/components/form";
import { PLATFORM_LABELS, type Category } from "@/lib/schema";
import { addCategoryAction, toggleCategoryAction } from "@/lib/actions/admin-actions";
import { requireAdmin } from "@/lib/auth";

export default async function AdminCategoriesPage() {
  await requireAdmin();
  const db = getDb();
  const platforms: Category["platform"][] = ["youtube", "instagram", "tiktok", "facebook"];

  return (
    <div className="space-y-6">
      <PageHeader title="카테고리 관리" description="광고와 캠페인을 등록할 때 고르는 채널별 카테고리입니다. 끄면 새로 등록할 때 보이지 않습니다." />

      <Card>
        <h2 className="text-base font-bold">카테고리 추가</h2>
        <form action={addCategoryAction} className="ops-compact-form mt-3 flex flex-wrap items-end gap-3">
          <Field label="플랫폼">
            <Select name="platform" defaultValue="youtube">
              {platforms.map((p) => (
                <option key={p} value={p}>{PLATFORM_LABELS[p]}</option>
              ))}
            </Select>
          </Field>
          <Field label="카테고리명">
            <Input name="name" placeholder="예: 브이로그" maxLength={30} pattern=".*\S.*" required />
          </Field>
          <SubmitButton>추가</SubmitButton>
        </form>
      </Card>

      {platforms.map((p) => {
        const cats = db.categories.filter((c) => c.platform === p).sort((a, b) => a.sort_order - b.sort_order);
        return (
          <Card key={p}>
            <h2 className="mb-3 text-base font-bold">{PLATFORM_LABELS[p]}</h2>
            <div className="flex flex-wrap gap-2">
              {cats.map((c) => (
                <form key={c.id} action={toggleCategoryAction}>
                  <input type="hidden" name="id" value={c.id} />
                  <button className="ops-category transition hover:opacity-80" aria-pressed={c.is_active}>
                    <Badge tone={c.is_active ? "purple" : "gray"}>
                      {c.name} {c.is_active ? "" : "(비활성)"}
                    </Badge>
                  </button>
                </form>
              ))}
            </div>
            <p className="mt-2 text-xs text-gray-400">카테고리를 클릭하면 활성/비활성이 전환됩니다.</p>
          </Card>
        );
      })}
    </div>
  );
}
