import { requireRole } from "@/lib/auth";
import { formatDate } from "@/lib/date";
import { PageHeader } from "@/components/ui";
import { DEFAULT_MIN_PAYOUT } from "@/lib/schema";
import { checkWithdrawal } from "@/lib/withdrawal";
import { AgencySettingsForms } from "@/components/agency/agency-settings-forms";
import { getDb } from "@/lib/db";

export default async function AgencySettingsPage() {
  const user = await requireRole("advertiser");
  const db = getDb();
  return (
    <div className="space-y-6">
      <PageHeader title="설정" description="사업자 정보, 알림, 비밀번호 등 계정 설정을 관리합니다." />
      <AgencySettingsForms
        name={user.name}
        email={user.email}
        nickname={user.nickname ?? ""}
        joinedAt={formatDate(user.created_at)}
        business={{ business_number: user.business_number ?? "", contact_name: user.contact_name ?? "", phone: user.phone ?? "", tax_email: user.tax_email ?? "" }}
        prefs={user.notification_prefs ?? {}}
        withdrawal={checkWithdrawal(db, user.id, db.settings.min_payout_amount ?? DEFAULT_MIN_PAYOUT)}
      />
    </div>
  );
}
