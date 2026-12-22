import { getDb } from "@/lib/db";
import { PageHeader, Table, Th, Td, StatusBadge, EmptyState } from "@/components/ui";
import { formatKRW } from "@/lib/money";
import { nameOf } from "@/lib/queries";
import { PAYMENT_TYPE_LABELS } from "@/lib/labels";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/date";

export default async function AdminPaymentsPage() {
  await requireAdmin();
  const db = getDb();
  const payments = [...db.payments].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return (
    <div>
      <PageHeader title="결제 내역 관리" description="전체 결제 트랜잭션" />
      {payments.length === 0 ? (
        <EmptyState title="결제 내역이 없습니다" />
      ) : (
        <Table>
          <thead>
            <tr><Th>회원</Th><Th>유형</Th><Th>금액</Th><Th>상태</Th><Th>프로바이더</Th><Th>일시</Th></tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id}>
                <Td>{nameOf(db, p.user_id)}</Td>
                <Td>{PAYMENT_TYPE_LABELS[p.payment_type] ?? p.payment_type}</Td>
                <Td>{formatKRW(p.amount)}</Td>
                <Td>
                  <StatusBadge status={p.status} />
                  {typeof p.metadata_json?.partial_refund_amount === "number" && (
                    <div className="mt-1 whitespace-nowrap text-[11px] font-semibold text-orange-600">
                      부분 환불 {Number(p.metadata_json.partial_refund_amount).toLocaleString("ko-KR")}원
                    </div>
                  )}
                </Td>
                <Td className="text-gray-500">{p.provider}</Td>
                <Td className="text-xs text-gray-400">{formatDateTime(p.created_at)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
