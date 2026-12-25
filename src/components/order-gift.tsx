"use client";

import { useActionState, useState } from "react";
import { CheckCircle2, Gift, Ticket } from "lucide-react";
import { giftPreviewAction } from "@/lib/actions/checkout-order-actions";
import { giftKinds, previewVoucher, type GiftKind, type nextGiftStep } from "@/lib/payment/methods";
import { formatKRW } from "@/lib/money";
import { SubmitButton } from "./form";
import { Input } from "./ui";

export function OrderGift({ id, kind, amount, step }: {
  id: string; kind: GiftKind; amount: number; step: ReturnType<typeof nextGiftStep>;
}) {
  const [state, action, pending] = useActionState(giftPreviewAction, { ok: false });
  const [input, setInput] = useState("");
  const code = previewVoucher(id);
  const valid = input === code;
  const name = giftKinds[kind];
  const price = formatKRW(amount);
  return <section className="pay-box order-gift" aria-label="상품권 처리">
    <div className="pay-line">
      <h2>{!step ? <CheckCircle2 /> : step === "purchase" ? <Gift /> : <Ticket />}
        {step === "purchase" ? "상품권 구매" : step === "register" ? "PIN 번호 입력" : step === "use" ? "상품권 사용" : "모의 사용 완료"}
      </h2>
      <strong>모의 결제 · 실제 청구 없음</strong>
    </div>
    <p>{name} · {price}</p>
    {!step ? <p className="pay-hint">이 주문의 테스트 PIN을 사용했어요. 실제 상품권과 잔액, 회원 등급은 변경되지 않았습니다.</p> :
      <form action={action} className="pay-actions" data-allow-reset>
        <input type="hidden" name="order_id" value={id} />
        <input type="hidden" name="step" value={step} />
        {step === "purchase" && <>
          <p className="pay-hint">구매를 확인하면 이 주문에만 쓸 수 있는 테스트 PIN을 발급합니다.</p>
          <SubmitButton className="pay-submit" size="lg" disabled={pending}
            confirmMessage={`${name} ${price}의 모의 구매를 진행할까요? 실제 상품권은 발급되지 않습니다.`}
            confirmLabel="구매 확인">상품권 구매하기</SubmitButton>
        </>}
        {step === "register" && <>
          <p id="pin-info" className="pay-hint">아래 테스트 PIN만 입력하세요. 실제 상품권 번호는 사용하지 마세요.</p>
          <button type="button" className="pay-fill-pin" onClick={() => setInput(code)} disabled={pending}>
            <b>{code}</b> 자동 입력
          </button>
          <label className="pay-label" htmlFor="order-pin">상품권 PIN 번호</label>
          <div className="pay-pin">
            <Input id="order-pin" value={input} autoComplete="off" spellCheck={false} autoCapitalize="characters"
              maxLength={code.length} placeholder="AP-TEST-XXXXXXXX" disabled={pending}
              onChange={event => setInput(event.target.value.trim().toUpperCase())}
              aria-describedby="pin-info pin-feedback" aria-invalid={!!input && !valid} />
            <SubmitButton className="pay-submit" size="lg" disabled={!valid || pending}>PIN 등록</SubmitButton>
          </div>
          <p id="pin-feedback" className="pay-hint" aria-live="polite">{!input ? "" : valid ? "PIN 번호가 일치합니다." : "이 주문에 표시된 테스트 PIN을 확인하세요."}</p>
          {/* 입력한 원문에는 name이 없다. 주문에서 생성한 테스트 코드만 제출한다. */}
          {valid && <input type="hidden" name="test_code" value={code} />}
        </>}
        {step === "use" && <>
          <p className="pay-hint">테스트 PIN을 등록했어요. 이 주문에 한 번만 사용할 수 있습니다.</p>
          <SubmitButton className="pay-submit" size="lg" disabled={pending}
            confirmMessage={`${name} ${price}의 테스트 PIN을 사용할까요? 실제 상품권 잔액은 차감되지 않습니다.`}
            confirmLabel="사용 확인">상품권 사용하기</SubmitButton>
        </>}
        {state.message && <p role="alert" className="text-sm text-red-700">{state.message}</p>}
      </form>}
  </section>;
}
