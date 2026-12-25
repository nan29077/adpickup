"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Landmark } from "lucide-react";
import { bankPreviewAction } from "@/lib/actions/checkout-order-actions";
import type { bankStage } from "@/lib/payment/methods";
import type { CheckoutOrder } from "@/lib/schema";
import { formatDateTime } from "@/lib/date";
import { formatKRW } from "@/lib/money";
import { SubmitButton } from "./form";
import { Button } from "./ui";

// 서버가 계산한 남은 시간을 사용해 단말의 시계 설정과 무관하게 만료 상태를 다시 조회한다.
export function BankExpiryRefresh({ remaining }: { remaining: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = window.setTimeout(() => router.refresh(), remaining + 100);
    return () => window.clearTimeout(timer);
  }, [remaining, router]);
  return null;
}

export function BankNumber({ reference }: { reference: string }) {
  const field = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(reference);
      setMessage("계좌번호를 복사했어요.");
    } catch {
      field.current?.focus();
      field.current?.select();
      setMessage("선택한 계좌번호를 직접 복사해 주세요.");
    }
  }
  return <div className="pay-bank-number">
    <input ref={field} aria-label="테스트 계좌번호" readOnly value={reference} onFocus={e => e.currentTarget.select()} />
    <Button type="button" variant="outline" onClick={copy}><Copy size={16} aria-hidden />계좌번호 복사</Button>
    <p role="status" className="pay-hint">{message}</p>
  </div>;
}

export function OrderBank({ id, amount, account, stage }: {
  id: string; amount: number; account: CheckoutOrder["bank_preview"]; stage: NonNullable<ReturnType<typeof bankStage>>;
}) {
  const [state, action, pending] = useActionState(bankPreviewAction, { ok: false });
  const waiting = stage === "waiting";
  const expired = stage === "expired";
  return <section className="pay-box order-bank" aria-label="테스트 가상계좌">
    <div className="pay-line">
      <h2><Landmark aria-hidden />테스트 가상계좌</h2>
      <strong>모의 결제 · 실제 송금 불가</strong>
    </div>
    {account && <>
      {waiting ? <BankNumber reference={account.reference} /> : <b className="break-all">{account.reference}</b>}
      <div className="pay-line"><span>발급 일시</span><b>{formatDateTime(account.issued_at)}</b></div>
      <div className="pay-line"><span>입금 기한 (한국 시간)</span><b>{formatDateTime(account.expires_at)}</b></div>
      {account.confirmed_at && <div className="pay-line"><span>모의 입금 확인</span><b>{formatDateTime(account.confirmed_at)}</b></div>}
    </>}
    <p className="pay-hint">{waiting ? "실제 송금 없이 아래 버튼으로 입금을 확인하세요. 입금 대기 중에는 주문을 취소할 수 있어요."
      : expired ? "입금 기한이 지났어요. 새 주문으로 계좌번호를 다시 발급받을 수 있어요."
      : stage === "cancelled" ? "주문이 취소되어 이 계좌는 사용할 수 없어요."
      : stage === "confirmed" ? "모의 입금을 확인했어요. 실제 결제, 잔액, 회원 등급은 변경되지 않았습니다."
      : "이 주문에만 사용할 수 있는 테스트 계좌번호를 발급합니다. 발급 후 24시간 동안 유효합니다."}</p>
    {(waiting || expired || stage === "unissued") && <form action={action} className="pay-actions">
      <input type="hidden" name="order_id" value={id} />
      <input type="hidden" name="step" value={waiting ? "confirm" : expired ? "reissue" : "issue"} />
      {waiting && <input type="hidden" name="reference" value={account?.reference} />}
      <SubmitButton className="pay-submit" size="lg" disabled={pending}
        confirmMessage={waiting ? `${formatKRW(amount)}의 모의 입금을 확인할까요? 실제 결제나 잔액 변동은 없습니다.` : undefined}
        confirmLabel="입금 확인">
        {waiting ? "모의 입금 확인" : expired ? "테스트 가상계좌 재발급" : "테스트 가상계좌 발급"}
      </SubmitButton>
      {state.message && <p role="alert" className="text-sm text-red-700">{state.message}</p>}
    </form>}
  </section>;
}
