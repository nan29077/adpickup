import { getDb } from "@/lib/db";
import { Card, PageHeader, Table, Th, Td, EmptyState, Badge, Input, Select } from "@/components/ui";
import { SubmitButton } from "@/components/form";
import { formatKRW } from "@/lib/money";
import { nameOf } from "@/lib/queries";
import { WALLET_TX_TYPE_LABELS, payoutStatusLabel } from "@/lib/labels";
import { processPayoutAction, releaseWalletTxAction, clearSsnAction } from "@/lib/actions/admin-actions";
import { decryptSensitive } from "@/lib/crypto";
import { requireAdmin } from "@/lib/auth";
import { SsnReveal } from "@/components/admin/ssn-reveal";
import type { PayoutRequest } from "@/lib/schema";
import { calcWithholding, incomeTaxRateOn, totalRateLabel } from "@/lib/withholding";

/** 지급 전: 오늘 지급할 때의 예상액, 지급 후: 확정해 기록한 금액 */
function PayoutTax({ payout }: { payout: PayoutRequest }) {
  if (payout.status === "rejected") return <>-</>;
  const saved = payout.withholding;
  if (payout.status === "paid" && !saved) return <span className="text-gray-400">기록 없음</span>;
  const tax = saved ?? calcWithholding(payout.amount);
  return (
    <div className="space-y-1 leading-5 md:min-w-[162px]">
      <p className="flex flex-wrap justify-between gap-x-2">소득세 <span>{formatKRW(tax.income_tax)}</span></p>
      <p className="flex flex-wrap justify-between gap-x-2">지방소득세 <span>{formatKRW(tax.local_tax)}</span></p>
      <p className="border-t border-gray-100 pt-1">
        <b className="block text-sm text-brand-purple">{formatKRW(tax.net_amount)}</b>
        {saved ? (tax.income_tax_rate ? `지급 (${totalRateLabel(tax.income_tax_rate)})` : "지급 (원천징수 안 함)") : `예상 (오늘 지급 시 ${totalRateLabel(tax.income_tax_rate)})`}
      </p>
    </div>
  );
}

export default async function AdminPayoutsPage({
  searchParams: searchParamsP,
}: {
  searchParams?: Promise<{ notice?: string; tone?: string }>;
}) {
  const searchParams = await searchParamsP;
  await requireAdmin();
  const notice = searchParams?.notice;
  const noticeIsError = searchParams?.tone === "error";
  const db = getDb();
  const payouts = [...db.payout_requests].sort((a, b) => (a.requested_at < b.requested_at ? 1 : -1));
  // 지급가능 처리 대기 중인 pending 수익(추천수당/캠페인 등)
  const pendingRewards = db.wallet_transactions.filter((t) => t.status === "pending");

  return (
    <div className="space-y-6">
      <PageHeader title="정산 / 출금 관리" description="수익 지급가능 전환 및 출금 신청 처리" />
      {notice && (
        <div className={`mb-4 rounded-xl px-4 py-3 text-sm font-medium ${noticeIsError ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"}`}>
          {notice}
        </div>
      )}

      <Card>
        <h2 className="mb-3 text-base font-bold">지급가능 전환 대기 ({pendingRewards.length})</h2>
        {pendingRewards.length === 0 ? (
          <EmptyState title="대기 중인 수익이 없습니다" />
        ) : (
          <Table>
            <thead>
              <tr><Th>회원</Th><Th>유형</Th><Th>금액</Th><Th>메모</Th><Th>처리</Th></tr>
            </thead>
            <tbody>
              {pendingRewards.map((t) => (
                <tr key={t.id}>
                  <Td>{nameOf(db, t.user_id)}</Td>
                  <Td><Badge tone="yellow">{WALLET_TX_TYPE_LABELS[t.type]}</Badge></Td>
                  <Td>{formatKRW(t.amount)}</Td>
                  <Td className="text-gray-500">{t.memo ?? "-"}</Td>
                  <Td>
                    <form action={releaseWalletTxAction}>
                      <input type="hidden" name="id" value={t.id} />
                      <SubmitButton size="sm">지급가능 처리</SubmitButton>
                    </form>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 text-base font-bold">출금 신청 ({payouts.length})</h2>
        {payouts.length === 0 ? (
          <EmptyState title="출금 신청이 없습니다" />
        ) : (
          <Table>
            <thead>
              <tr><Th>회원</Th><Th>신청 금액</Th><Th>원천징수 / 실지급액</Th><Th>계좌</Th><Th>주민번호</Th><Th>상태</Th><Th>처리</Th></tr>
            </thead>
            <tbody>
              {payouts.map((p) => (
                <tr key={p.id}>
                  <Td>{nameOf(db, p.user_id)}</Td>
                  <Td>{formatKRW(p.amount)}</Td>
                  <Td className="text-xs text-gray-600">
                    <PayoutTax payout={p} />
                  </Td>
                  <Td className="text-xs text-gray-500">{p.bank_name} {decryptSensitive(p.bank_account_number)} ({p.account_holder})</Td>
                  <Td>
                    {p.resident_id_number ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <SsnReveal payoutId={p.id} masked={`${decryptSensitive(p.resident_id_number).replace(/\D/g, "").slice(0, 6)}-*******`} />
                        <form action={clearSsnAction.bind(null, p.id)}>
                          <SubmitButton size="sm" variant="danger" confirmMessage="저장된 주민등록번호를 삭제할까요? 삭제 후에는 복구할 수 없습니다.">주민번호 삭제</SubmitButton>
                        </form>
                      </div>
                    ) : (
                      <span className="text-xs text-gray-400">{p.resident_id_cleared_at ? "삭제됨" : "미입력"}</span>
                    )}
                  </Td>
                  <Td>
                    <Badge tone={payoutStatusLabel(p.status).tone}>{payoutStatusLabel(p.status).label}</Badge>
                    {["requested", "approved", "paid"].includes(p.status) &&
                      !db.wallet_transactions.some((t) => t.type === "payout" && t.related_table === "payout_requests" && t.related_id === p.id && t.status !== "cancelled") && (
                        <div className="mt-1 text-[11px] font-semibold text-red-600">원장 누락 · 데이터 보정 필요</div>
                      )}
                  </Td>
                  <Td>
                    <div className="ops-member-actions flex flex-wrap gap-2">
                      {p.status === "requested" && (
                        <form action={processPayoutAction}>
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="decision" value="approve" />
                          <SubmitButton size="sm">승인</SubmitButton>
                        </form>
                      )}
                      {p.status === "approved" && (
                        <form action={processPayoutAction}>
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="decision" value="paid" />
                          <div className="flex min-w-0 flex-col gap-2 md:min-w-[168px]">
                            <Select name="withholding" aria-label="원천징수 방식" defaultValue="auto">
                              <option value="auto">원천징수 {totalRateLabel(incomeTaxRateOn(new Date()))}</option>
                              <option value="none">안 함 (세금계산서)</option>
                            </Select>
                            <SubmitButton size="sm" confirmMessage={"실지급액을 이체한 뒤 눌러 주세요.\n지급완료로 바꾸면 세액이 확정되고 주민등록번호가 삭제됩니다. 신고에 필요하면 먼저 확인해 주세요."}>지급완료</SubmitButton>
                          </div>
                        </form>
                      )}
                      {(p.status === "requested" || p.status === "approved") && (
                        <form action={processPayoutAction} className="flex min-w-0 flex-wrap items-center gap-2">
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="decision" value="reject" />
                          <Input name="memo" required minLength={2} maxLength={300} aria-label="반려 사유" placeholder="반려 사유 (회원에게 전달)" className="w-44 grow" />
                          <SubmitButton size="sm" variant="danger" confirmLabel="반려하기" confirmMessage={`${formatKRW(p.amount)} 출금 신청을 반려할까요?\n금액은 회원의 지급 가능 잔액으로 돌아갑니다. 이미 이체했다면 반려하지 마세요.`}>반려</SubmitButton>
                        </form>
                      )}
                      {p.status === "rejected" && p.admin_memo && <p className="whitespace-normal text-xs text-gray-500">사유: {p.admin_memo}</p>}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
