"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { SubmitButton } from "@/components/form";
import { Input } from "@/components/ui";
import { chargePointsAction } from "@/lib/actions/point-actions";
import { POINT_CHARGE_MAX, POINT_CHARGE_UNIT, validPointCharge } from "@/lib/agency";
import { formatKRW, formatPoint } from "@/lib/money";
import { ChoiceFields, defaultChoice, PaymentNotice, PaymentSelector, type PaymentChoice } from "@/components/payment-choice";

const increments = [100_000, 500_000, 1_000_000, 5_000_000];

/** 대행사 포인트 충전: 가입비·크레딧 결제와 같은 결제수단 선택기를 쓴다 */
export function PointCheckout({ ready, gift: startWithGift = false }: { ready: boolean; gift?: boolean }) {
  const [choice, setChoice] = useState<PaymentChoice>(startWithGift ? { ...defaultChoice, method: "gift_certificate" } : defaultChoice);
  const [input, setInput] = useState("");
  const [overLimit, setOverLimit] = useState(false);
  const amount = Number(input);
  const valid = validPointCharge(amount);
  const gift = choice.method === "gift_certificate";
  const pin = gift && choice.giftMode === "pin";

  function selectAmount(value: string) {
    setInput(value);
    setOverLimit(false);
  }
  function add(increment: number) {
    if (amount + increment > POINT_CHARGE_MAX) return setOverLimit(true);
    selectAmount(String(amount + increment));
  }

  return (
    <div className="pay-credit">
      <div className="pay-credit-method">
        <h2 className="text-lg font-bold">포인트 충전</h2>
        <p className="pay-hint">1P는 1원이에요. 충전한 포인트는 광고를 등록할 때 차감됩니다.</p>
        <PaymentSelector choice={choice} onChange={setChoice} />
        {pin && (ready ? <p className="pay-hint">금액을 선택한 뒤 결제 단계에서 주문용 테스트 PIN을 입력해 주세요.</p> :
          <label className="pay-label">보유 상품권 PIN 번호
            <Input className="mt-2" disabled placeholder="결제 준비 중" />
          </label>)}
        <PaymentNotice ready={ready} />
      </div>

      <div className="pay-credit-amount">
        <div className="pay-heading">
          <h3 className="pay-label">{gift && !pin ? "상품권 구매 금액" : "충전 금액 선택"}</h3>
          <button type="button" onClick={() => selectAmount("")}>초기화</button>
        </div>
        <div className="pay-increments">
          {increments.map((won) => (
            <button type="button" key={won} onClick={() => add(won)}>+ {formatKRW(won)}</button>
          ))}
        </div>
        <p className="pay-hint">누를 때마다 금액이 더해져요. 한 번에 최대 1억원까지 충전할 수 있어요.</p>
        <div className="pay-custom">
          <label htmlFor="point_amount">직접 입력 (원)</label>
          <Input type="text" inputMode="numeric" id="point_amount" value={input}
            disabled={!ready} autoComplete="off" aria-describedby="point-amount-help"
            aria-invalid={!!input && !valid}
            onChange={(event) => {
              const digits = event.target.value.replaceAll(",", "");
              if (/^\d*$/.test(digits)) selectAmount(digits.replace(/^0+(?=\d)/, ""));
            }}
            maxLength={11} placeholder={ready ? "1,000원부터" : "입력 불가"} />
        </div>
        <div id="point-amount-help" className="pay-hint">
          {overLimit || amount > POINT_CHARGE_MAX ? <p role="alert" className="text-red-700">1억원을 초과할 수 없어요.</p>
            : input && !valid ? <p role="alert" className="text-red-700">1,000원 이상, {POINT_CHARGE_UNIT.toLocaleString("ko-KR")}원 단위로 입력해 주세요.</p>
            : !ready ? "금액 버튼으로 미리 볼 수 있어요. 직접 입력과 결제는 할 수 없어요." : "1,000원 이상, 1,000원 단위로 입력해 주세요."}
        </div>

        <div className="pay-total mt-4" aria-live="polite">
          <span>{gift && !pin ? "총 구매 금액" : "총 결제 금액"}</span>
          <strong>{formatKRW(valid ? amount : 0)}</strong>
          <small>충전 예정 {formatPoint(valid ? amount : 0)}</small>
        </div>
        <form action={ready ? chargePointsAction : undefined} className="mt-3">
          <ChoiceFields choice={choice} />
          <input type="hidden" name="amount" value={valid ? amount : ""} />
          <SubmitButton size="lg" className="w-full" disabled={!ready || !valid}>
            {!ready ? "현재 충전할 수 없어요" : !gift ? "가상계좌 결제 단계로" : pin ? "테스트 PIN 입력 단계로" : "상품권 구매 단계로"}
            {ready && <ArrowRight size={17} />}
          </SubmitButton>
        </form>
      </div>
    </div>
  );
}
