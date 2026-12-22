import Link from "next/link";
import { methodLabels, paymentStage } from "@/lib/payment/methods";
import { getDb } from "@/lib/db";
import { PageHeader, Table, Th, Td, StatusBadge, EmptyState } from "@/components/ui";
import { formatKRW } from "@/lib/money";
import { nameOf } from "@/lib/queries";
import { PAYMENT_TYPE_LABELS } from "@/lib/labels";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/date";

export default async function AdminPaymentsPage({searchParams}:{searchParams:Promise<{method?:string}>}) {
  const {method} = await searchParams;
  await requireAdmin();
  const db = getDb();
  const payments = db.payments.filter(p=>!method || p.method===method || (method==="waiting" && paymentStage(p)==="waiting_deposit")).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return (
    <div>
      <PageHeader title="결제 관리" description="회원별 결제수단과 승인 상태, 가상계좌 입금 기한을 확인하세요." />
      <nav className="ops-jumps mb-5" aria-label="결제 필터">
        {[["","전체"],["virtual_account","가상계좌"],["gift_certificate","상품권"],["waiting","입금 대기"]].map(([value,label])=>
          <Link key={value} href={value?"/admin/payments?method="+value:"/admin/payments"} aria-current={(method || "")===value?"page":undefined}>{label}</Link>)}
      </nav>
      {payments.length === 0 ? (
        <EmptyState title="결제 내역이 없습니다" />
      ) : (
        <Table>
          <thead>
            <tr><Th>회원</Th><Th>유형</Th><Th>금액</Th><Th>상태</Th><Th>결제수단</Th><Th>거래 구분</Th><Th>결제일 또는 신청일</Th></tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id}>
                <Td>{nameOf(db, p.user_id)}</Td>
                <Td>{PAYMENT_TYPE_LABELS[p.payment_type] ?? p.payment_type}</Td>
                <Td>{formatKRW(p.amount)}</Td>
                <Td>
                  <StatusBadge status={paymentStage(p)} />
                  {p.status==="pending" && p.deposit && <div className="text-xs text-slate-500">입금 기한 {formatDateTime(p.deposit.expiresAt)}</div>}
                  {typeof p.metadata_json?.partial_refund_amount === "number" && (
                    <div className="mt-1 whitespace-nowrap text-[11px] font-semibold text-orange-600">
                      부분 환불 {Number(p.metadata_json.partial_refund_amount).toLocaleString("ko-KR")}원
                    </div>
                  )}
                </Td>
                <Td>{p.method ? methodLabels[p.method]:"미선택"}</Td>
                <Td className="text-gray-500">{p.provider==="mock"?"테스트":p.provider}</Td>
                <Td className="text-xs text-gray-400">{formatDateTime(p.paid_at ?? p.created_at)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </div>
  );
}
