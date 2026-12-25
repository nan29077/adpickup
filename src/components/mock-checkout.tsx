"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { ArrowRight, Clock, ShoppingCart } from "lucide-react";
import { Button, Input, LinkButton } from "@/components/ui";
import { BankNumber } from "./order-bank";
import { ConfirmDialog, SubmitButton } from "@/components/form";
import { cancelPendingPaymentAction, confirmPaymentAction, issueDepositAction } from "@/lib/actions/payment-actions";
import { giftKinds, previewVoucher, type Deposit, type GiftMode } from "@/lib/payment/methods";
import { formatKRW } from "@/lib/money";
import { formatDateTime } from "@/lib/date";
import {
  BankGuide, ChoiceFields, defaultChoice, GiftKindSelect, PayColumns, PaymentNotice, PaymentStart, PaymentTabs, PayStep, PayTotal,
  type PaymentChoice,
} from "./payment-choice";

interface CheckoutProps {
  amount: number;
  orderName: string;
  ready: boolean;
  blockedReason?: string;
  canCancel?: boolean;
  /** 왼쪽 1단계에 보여 줄 결제 항목 */
  children: ReactNode;
}

// 주문 화면과 결제 수단 선택 화면을 열어 둔 동안에도 입금 기한을 반영한다.
function useDepositExpired(deposit: Deposit | null) {
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (!deposit) return;
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, Date.parse(deposit.expiresAt) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [deposit]);
  return expired;
}

// 입금 대기 중 수단을 바꿀 때는 발급된 계좌의 주문부터 종료한다.
function usePaymentSelection(initial: PaymentChoice, waiting: boolean, cancelId?: string) {
  const [choice, setChoice] = useState(initial);
  const [request, setRequest] = useState<"restart" | "gift" | null>(null);
  const [busy, startTransition] = useTransition();
  const [showError, setShowError] = useState(false);
  const changeToGift = request === "gift";
  const cancel = () => {
    if (!cancelId || busy) return;
    const data = new FormData();
    data.set("payment_id", cancelId);
    if (changeToGift) data.set("method", "gift_certificate");
    setRequest(null);
    setShowError(false);
    startTransition(async () => {
      await cancelPendingPaymentAction(data);
      // 성공하면 결제 수단 선택 화면으로 이동한다. 승인 중처럼 취소할 수 없는 경우만 남는다.
      setShowError(true);
    });
  };
  const tabs = <PaymentTabs choice={choice} locked={busy || (waiting && !cancelId)}
    onChange={next => {
      if (waiting && next.method === "gift_certificate") setRequest("gift");
      else setChoice(next);
    }} />;
  const cancelControl = cancelId && <>
    <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => setRequest("restart")}>
      {busy ? "취소 처리 중…" : "결제 취소"}
    </Button>
    {showError && <p role="alert" className="text-red-700">주문 상태를 확인하고 다시 시도해 주세요. 승인 진행 중에는 취소할 수 없어요.</p>}
    {request && <ConfirmDialog
      message={changeToGift
        ? "입금 대기 중인 주문을 취소하고 상품권으로 변경할까요? 기존 가상계좌는 더 이상 사용할 수 없어요."
        : waiting ? "입금 대기 중인 주문을 취소할까요? 기존 가상계좌는 사용할 수 없게 되고 결제 수단을 다시 선택할 수 있어요."
          : "이 주문을 취소하고 결제 수단을 다시 선택할까요?"}
      confirmLabel={changeToGift ? "상품권으로 변경" : "취소하고 다시 선택"}
      cancelLabel="기존 주문 유지" onConfirm={cancel} onCancel={() => setRequest(null)} />}
  </>;
  return { choice, setChoice, tabs, cancelControl, busy };
}

const expiredText = "입금 기한이 지났습니다. 결제 수단을 다시 선택하세요.";

/** 가입비 결제 시작 화면. 입금 대기 주문도 이곳에서 계속 진행하거나 취소할 수 있다. */
export function SignupCheckout({ amount, orderName, ready, startAction, pendingId, canCancel, deposit, gift, children }: CheckoutProps & {
  pendingId?: string;
  deposit: Deposit | null;
  gift: boolean;
  startAction: (data: FormData) => Promise<void>;
}) {
  const expired = useDepositExpired(deposit);
  const waiting = deposit && !expired;
  const { choice, setChoice, tabs, cancelControl, busy } = usePaymentSelection(
    gift && !waiting ? { ...defaultChoice, method: "gift_certificate" } : defaultChoice,
    !!waiting, canCancel ? pendingId : undefined,
  );
  return (
    <section className="pay-checkout">
      {tabs}
      <PayColumns
        left={<>{children}<PayTotal label={orderName} amount={amount} /></>}
        right={<>
          {expired && <p role="status" className="text-sm text-red-700">{expiredText}</p>}
          {waiting && pendingId ? (
            <PayStep step={2} title="가상계좌로 입금하기" text="입금 대기 중인 주문이 있어요.">
              <div className="pay-box">
                <div className="pay-waiting">
                  <p><Clock size={16} />입금 대기</p>
                  <p>입금 기한 {formatDateTime(deposit.expiresAt)}</p>
                  {canCancel && <p className="pay-hint">상품권 결제를 선택하면 기존 주문을 취소하고 수단을 바꿀 수 있어요.</p>}
                </div>
                <LinkButton href={`/payment/${encodeURIComponent(pendingId)}?next=/payment/activate`} size="lg" className="pay-submit">기존 가상계좌 확인 <ArrowRight size={17}/></LinkButton>
              </div>
              <PaymentNotice ready={ready} />
            </PayStep>
          ) : <PaymentStart purpose="signup_fee" choice={choice} onChange={setChoice} amount={amount} item="프로회원 가입비" action={startAction} ready={ready} locked={busy} />}
          {cancelControl && <div className="pay-actions">{cancelControl}</div>}
        </>}
      />
    </section>
  );
}

function TestPin({ paymentId, ready }: { paymentId: string; ready: boolean }) {
  const [voucher, setVoucher] = useState("");
  const code = previewVoucher(paymentId);
  const valid = ready && voucher === code;

  return <div>
    <label className="pay-label" htmlFor="voucher">상품권 PIN 번호</label>
    <div className="pay-pin">
      <Input id="voucher" type="text" autoComplete="off" spellCheck={false} disabled={!ready}
        value={voucher} onChange={e => setVoucher(e.target.value.trim().toUpperCase())}
        maxLength={code.length} required placeholder="주문 전용 PIN 입력"
        aria-describedby="voucher-help" aria-invalid={!!voucher && !valid} />
      <SubmitButton disabled={!valid} size="lg" className="pay-submit">상품권 사용하기</SubmitButton>
    </div>
    <div id="voucher-help" className="pay-hint">
      {ready ? <>
        <button type="button" className="pay-fill-pin" onClick={() => setVoucher(code)}>
          번호 입력 <b>{code}</b>
        </button>
        {voucher && !valid && <p role="alert" className="text-red-700">이 주문의 PIN과 일치하지 않아요. ‘번호 입력’을 눌러 주세요.</p>}
      </> : "현재는 PIN 번호를 입력할 수 없어요."}
    </div>
    {/* 원본 입력에는 name을 주지 않는다. 주문에 발급한 모의 번호만 서버로 보낸다. */}
    {valid && <input type="hidden" name="voucher" value={code} />}
  </div>;
}

/** 주문 화면. 선택한 수단으로 계좌를 발급하거나 상품권을 사용해 결제를 마친다. */
export function MockCheckout({ paymentId, amount, orderName, ready, deposit, canCancel, initialChoice = defaultChoice, depositExpired = false, blockedReason, children }: CheckoutProps & {
  paymentId: string;
  deposit: Deposit | null;
  initialChoice?: PaymentChoice;
  depositExpired?: boolean;
}) {
  const expired = useDepositExpired(deposit) || depositExpired;
  const waiting = deposit && !expired;
  const { choice, setChoice, tabs, cancelControl, busy } = usePaymentSelection(
    deposit ? defaultChoice : initialChoice, !!waiting, canCancel ? paymentId : undefined,
  );
  const bank = choice.method === "virtual_account";
  // 앞 화면에서 고른 방법을 먼저 보여 준다.
  const giftModes: GiftMode[] = initialChoice.giftMode === "pin" ? ["pin", "purchase"] : ["purchase", "pin"];

  function giftForm(giftMode: GiftMode) {
    return (
      <form className="pay-box" action={ready ? confirmPaymentAction : undefined} data-allow-reset>
        <input type="hidden" name="payment_id" value={paymentId} />
        <ChoiceFields choice={{ ...choice, giftMode }} />
        <GiftKindSelect choice={choice} onChange={setChoice} locked={busy} />
        {giftMode === "pin" ? <TestPin key={choice.giftKind} paymentId={paymentId} ready={ready && !busy} /> : <>
          <div className="pay-line"><span>구매 금액</span><b>{formatKRW(amount)}</b></div>
          <SubmitButton disabled={!ready || busy} size="lg" className="pay-submit"
            confirmMessage={`${giftKinds[choice.giftKind]} ${formatKRW(amount)}을 구매해 이 주문에 사용할까요? 실제 금액이 청구되거나 상품권이 발급되지는 않아요.`}
            confirmLabel="구매 확인">
            <ShoppingCart size={19} aria-hidden />상품권 구매하기
          </SubmitButton>
        </>}
      </form>
    );
  }

  return (
    <section className="pay-checkout">
      {tabs}
      <PayColumns
        left={<>{children}<PayTotal label={orderName} amount={amount} /></>}
        right={<>
          {expired && <p role="status" className="text-sm text-red-700">{expiredText}</p>}
          {!bank ? giftModes.map((mode, index) => (
            <PayStep key={mode} step={index + 2} title={mode === "pin" ? "상품권 사용하기" : "상품권 구매"}
              text={mode === "pin" ? "가지고 있는 상품권의 PIN 번호를 입력하세요." : "구매한 상품권은 이 주문에 바로 사용돼요."}>
              {giftForm(mode)}
            </PayStep>
          )) : waiting ? (
            <PayStep step={2} title="가상계좌로 입금하기" text="기한 안에 아래 입금 확인 버튼을 눌러 주세요.">
              <form className="pay-box" action={ready ? confirmPaymentAction : undefined} data-allow-reset>
                <input type="hidden" name="payment_id" value={paymentId} />
                <ChoiceFields choice={choice} />
                <input type="hidden" name="reference" value={deposit.reference} />
                <div className="pay-waiting">
                  <p><Clock size={16} />입금 대기</p>
                  <strong>테스트 가상계좌 · 실제 송금 불가</strong>
                  <BankNumber reference={deposit.reference} />
                  <p>입금액 {formatKRW(amount)}</p>
                  <p>기한 {formatDateTime(deposit.expiresAt)} (한국 시간)</p>
                  {canCancel && <p className="pay-hint mt-2">수단을 바꾸려면 ‘상품권 결제’를, 처음부터 다시 시작하려면 ‘결제 취소’를 선택하세요.</p>}
                </div>
                <SubmitButton className="pay-submit" size="lg" disabled={!ready || busy}>입금 확인</SubmitButton>
              </form>
            </PayStep>
          ) : (
            <PayStep step={2} title="가상계좌로 입금하기" text="계좌를 발급받아 입금하면 결제가 끝나요.">
              <form className="pay-box" action={ready ? issueDepositAction : undefined}>
                <input type="hidden" name="payment_id" value={paymentId} />
                <BankGuide />
                <SubmitButton disabled={!ready || busy} className="pay-submit" size="lg">
                  가상계좌 발급 <ArrowRight size={17} />
                </SubmitButton>
              </form>
            </PayStep>
          )}
          <PaymentNotice ready={ready} blockedReason={blockedReason} />
          {cancelControl && <div className="pay-actions">{cancelControl}</div>}
        </>}
      />
    </section>
  );
}
