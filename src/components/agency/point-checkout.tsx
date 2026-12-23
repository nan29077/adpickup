"use client";

import { useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { SubmitButton } from "@/components/form";
import { Input } from "@/components/ui";
import { chargePointsAction } from "@/lib/actions/point-actions";
import { POINT_CHARGE_MAX, POINT_CHARGE_UNIT, validPointCharge } from "@/lib/agency";
import { formatKRW, formatPoint } from "@/lib/money";
import { ChoiceFields, defaultChoice, PaymentHeading, PaymentNotice, PaymentSelector, type PaymentChoice } from "@/components/payment-choice";

const increments = [50_000, 100_000, 300_000, 500_000];

/** 대행사 포인트 충전: 가입비·크레딧 결제와 같은 결제수단 선택기를 쓴다 */
export function PointCheckout({ ready, gift: startWithGift = false }: { ready: boolean; gift?: boolean }) {
  const [choice, setChoice] = useState<PaymentChoice>(startWithGift ? { ...defaultChoice, method: "gift_certificate" } : defaultChoice);
  const [input, setInput] = useState("");
  const [overLimit, setOverLimit] = useState(false);
  const amount = Number(input.replaceAll(",", ""));
  const valid = validPointCharge(amount);
  const gift = choice.method === "gift_certificate";
  const pin = gift && choice.giftMode === "pin";

  function selectAmount(value: string) {
    setInput(value);
    setOverLimit(false);
  }
  function add(increment: number) {
    if (amount + increment > POINT_CHARGE_MAX) return setOverLimit(true);
    selectAmount((amount + increment).toLocaleString("ko-KR"));
  }

  return (
    <section className="pay-checkout">
      <header>
        <PaymentHeading title="포인트 충전" ready={ready} />
        <p className="pay-hint">1P는 1원입니다. 광고 등록에 쓸 수 있어요.</p>
      </header>
      <PaymentSelector choice={choice} onChange={setChoice} />
      {pin && ready && <p className="pay-hint">다음 단계에서 이 주문의 테스트 PIN을 입력해 주세요.</p>}

      <div>
        <h3 className="pay-label">{gift && !pin ? "상품권 구매 금액" : "충전 금액 선택"}</h3>
        <div className="pay-increments">
          {increments.map((won) => (
            <button type="button" key={won} onClick={() => add(won)}>+ {formatKRW(won)}</button>
          ))}
        </div>
        <p className="pay-hint mt-2">버튼을 누를 때마다 선택한 금액이 더해집니다.</p>
        <div className="pay-custom">
          <label htmlFor="point_amount">직접 입력 (원)</label>
          <Input type="text" inputMode="numeric" id="point_amount" value={input}
            onBlur={() => { if (input) setInput(amount.toLocaleString("ko-KR")); }}
            disabled={!ready} autoComplete="off" aria-describedby="point-amount-help"
            aria-invalid={!!input && !valid}
            onChange={(event) => {
              const digits = event.target.value.replaceAll(",", "");
              if (/^\d*$/.test(digits)) selectAmount(digits.replace(/^0+(?=\d)/, ""));
            }}
            maxLength={11} placeholder={ready ? "1천 원 ~ 1억 원" : "입력 불가"} />
        </div>
        <div id="point-amount-help" className="pay-hint mt-1 text-right">
          {amount > POINT_CHARGE_MAX ? <p role="alert" className="text-red-700">1억 원을 초과할 수 없어요.</p>
            : input && !valid ? <p role="alert" className="text-red-700">1,000원 이상, {POINT_CHARGE_UNIT.toLocaleString("ko-KR")}원 단위로 입력해 주세요.</p>
            : overLimit ? <p role="alert" className="text-red-700">1억 원을 초과해 금액을 더하지 않았어요.</p>
            : !ready ? "금액 버튼으로 미리 볼 수 있어요. 직접 입력과 결제는 할 수 없어요." : "1,000원 단위로 최대 1억 원까지 입력하세요."}
        </div>
      </div>

      <div className="pay-total point-total">
        <div>
          <span>{gift && !pin ? "총 구매 금액" : "총 결제 금액"}</span>
          <button type="button" onClick={() => selectAmount("")}><RotateCcw size={14} aria-hidden />초기화</button>
        </div>
        <div aria-live="polite" aria-atomic="true">
          <span>충전 예정 {formatPoint(valid ? amount : 0)}</span>
          <strong>{formatKRW(valid ? amount : 0)}</strong>
        </div>
      </div>
      <form action={ready ? chargePointsAction : undefined}>
        <ChoiceFields choice={choice} />
        <input type="hidden" name="amount" value={valid ? amount : ""} />
        <SubmitButton size="lg" className="pay-submit" disabled={!ready || !valid}>
          {!ready ? "현재 충전할 수 없어요" : !gift ? "가상계좌 결제 단계로" : pin ? "테스트 PIN 입력 단계로" : "상품권 구매 단계로"}
          {ready && <ArrowRight size={17} />}
        </SubmitButton>
      </form>
      <PaymentNotice ready={ready} />
    </section>
  );
}
