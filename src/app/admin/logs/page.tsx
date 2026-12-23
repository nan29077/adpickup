import { getDb } from "@/lib/db";
import { PageHeader, Table, Th, Td, EmptyState } from "@/components/ui";
import { nameOf } from "@/lib/queries";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/date";
import { auditActionLabel, auditTargetLabel } from "@/lib/audit-labels";

export default async function AdminLogsPage() {
  await requireAdmin();
  const db = getDb();
  const logs = [...db.audit_logs].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 200);
  return (
    <div>
      <PageHeader title="감사 로그" description="관리자 및 주요 작업 기록 (최근 200건)" />
      {logs.length === 0 ? (
        <EmptyState title="로그가 없습니다" />
      ) : (
        <Table>
          <thead>
            <tr><Th>일시</Th><Th>행위자</Th><Th>작업</Th><Th>대상</Th></tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <Td className="text-xs text-gray-400">{formatDateTime(l.created_at)}</Td>
                <Td>{l.actor_id ? nameOf(db, l.actor_id) : "시스템"}</Td>
                <Td>{auditActionLabel(l.action)}</Td>
                <Td className="text-gray-500">{auditTargetLabel(l.target_table)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
