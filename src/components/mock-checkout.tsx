"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Clock } from "lucide-react";
import { Input } from "@/components/ui";
import { SubmitButton } from "@/components/form";
import { confirmPaymentAction, issueDepositAction } from "@/lib/actions/payment-actions";
import { giftKinds, previewVoucher, type Deposit } from "@/lib/payment/methods";
import { formatKRW } from "@/lib/money";
import { formatDateTime } from "@/lib/date";
import { ChoiceFields, defaultChoice, PaymentNotice, PaymentSelector, type PaymentChoice } from "./payment-choice";

interface CheckoutProps {
  amount: number;
  orderName: string;
  ready: boolean;
  blockedReason?: string;
}

function Total({ amount, orderName }: Pick<CheckoutProps, "amount" | "orderName">) {
  return <div className="pay-total">
    <span>{orderName}</span>
    <strong>{formatKRW(amount)}</strong>
  </div>;
}

/** 가입비 결제 시작 화면. 대기 주문을 생성하거나 재사용한 뒤 주문 화면에서만 승인한다. */
export function SignupCheckout({ amount, orderName, ready, startAction }: CheckoutProps & {
  startAction: (data: FormData) => Promise<void>;
}) {
  const [choice, setChoice] = useState(defaultChoice);
  return (
    <section className="pay-checkout">
      <Total amount={amount} orderName={orderName} />
      <PaymentSelector choice={choice} onChange={setChoice} />
      <PaymentNotice ready={ready} />
      <form action={ready ? startAction : undefined}>
        <ChoiceFields choice={choice} />
        <SubmitButton disabled={!ready} className="w-full" size="lg">
          {ready ? <>가입비 결제 시작하기 <ArrowRight size={17} /></> : "온라인 결제를 준비 중입니다"}
        </SubmitButton>
      </form>
    </section>
  );
}

function TestPin({ paymentId, ready }: { paymentId: string; ready: boolean }) {
  const [voucher, setVoucher] = useState("");
  const code = previewVoucher(paymentId);
  const valid = ready && voucher === code;

  return <>
    <label className="pay-label" htmlFor="voucher">보유 상품권 PIN 번호</label>
    <Input id="voucher" type="text" autoComplete="off" spellCheck={false} disabled={!ready}
      value={voucher} onChange={e => setVoucher(e.target.value.trim().toUpperCase())}
      maxLength={code.length} required placeholder={ready ? "테스트 PIN 번호 입력" : "결제 준비 중"}
      aria-describedby="voucher-help" aria-invalid={!!voucher && !valid} />
    <div id="voucher-help" className="pay-hint">
      {ready ? <>
        <button type="button" className="pay-fill-pin" onClick={() => setVoucher(code)}>
          테스트 번호 입력 <b>{code}</b>
        </button>
        {voucher && !valid && <p role="alert" className="text-red-700">이 주문의 테스트 PIN만 사용할 수 있어요.</p>}
      </> : "현재는 PIN 번호를 입력할 수 없어요."}
    </div>
    {/* 원본 입력에는 name을 주지 않는다. 주문에 발급한 모의 번호만 서버로 보낸다. */}
    {valid && <input type="hidden" name="voucher" value={code} />}
    <SubmitButton disabled={!valid} size="lg" className="mt-3 w-full">테스트 상품권 사용하기</SubmitButton>
  </>;
}

export function MockCheckout({ paymentId, amount, orderName, ready, deposit, initialChoice = defaultChoice, depositExpired = false, blockedReason }: CheckoutProps & {
  paymentId: string;
  deposit: Deposit | null;
  initialChoice?: PaymentChoice;
  depositExpired?: boolean;
}) {
  const [choice, setChoice] = useState<PaymentChoice>(deposit ? defaultChoice : initialChoice);
  const [expired, setExpired] = useState(depositExpired);
  const waiting = deposit && !expired;
  const bank = choice.method === "virtual_account";
  const purchase = !bank && choice.giftMode === "purchase";

  useEffect(() => {
    if (!deposit) return;
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, Date.parse(deposit.expiresAt) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [deposit]);

  return (
    <section className="pay-checkout">
      <Total amount={amount} orderName={orderName} />
      <PaymentSelector choice={choice} onChange={setChoice} locked={!!waiting && ready} />
      <PaymentNotice ready={ready} blockedReason={blockedReason} />
      {expired && <p role="status" className="text-sm text-red-700">입금 기한이 지났습니다. 결제 수단을 다시 선택하세요.</p>}

      {bank && !waiting ? (
        <form action={ready ? issueDepositAction : undefined}>
          <input type="hidden" name="payment_id" value={paymentId} />
          <SubmitButton disabled={!ready} className="w-full" size="lg">
            {ready ? "테스트 가상계좌 발급" : "가상계좌 발급 준비 중"} <ArrowRight size={17} />
          </SubmitButton>
        </form>
      ) : (
        <form action={ready ? confirmPaymentAction : undefined} data-allow-reset>
          <input type="hidden" name="payment_id" value={paymentId} />
          <ChoiceFields choice={choice} />
          {bank && waiting ? <>
            <input type="hidden" name="reference" value={deposit.reference} />
            <div className="pay-waiting">
              <p><Clock size={16} />입금 대기</p>
              <strong>모의 계좌 {deposit.reference}</strong>
              <p>입금액 {formatKRW(amount)}</p>
              <p>기한 {formatDateTime(deposit.expiresAt)} (한국 시간)</p>
            </div>
            <SubmitButton className="w-full" size="lg" disabled={!ready}>테스트 입금 확인</SubmitButton>
          </> : purchase ? (
            <SubmitButton disabled={!ready} size="lg" className="w-full"
              confirmMessage={`${giftKinds[choice.giftKind]} ${formatKRW(amount)}을 모의 구매해 이 주문을 결제할까요? 실제 금액이 청구되거나 상품권이 발급되지는 않아요.`}
              confirmLabel="테스트 구매 확인">
              {ready ? "테스트 상품권 구매하기" : "상품권 구매 준비 중"} <ArrowRight size={17} />
            </SubmitButton>
          ) : <TestPin key={choice.giftKind} paymentId={paymentId} ready={ready} />}
        </form>
      )}
      <p className="pay-hint text-center">결제 전 <a href="/refund" target="_blank" rel="noreferrer">환불정책</a>과 <a href="/terms" target="_blank" rel="noreferrer">이용약관</a>을 확인하세요.</p>
    </section>
  );
}
