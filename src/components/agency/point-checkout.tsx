"use client";

import { useState, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { Input } from "@/components/ui";
import { chargePointsAction } from "@/lib/actions/point-actions";
import { POINT_CHARGE_MAX, POINT_CHARGE_UNIT, validPointCharge } from "@/lib/agency";
import { formatPoint } from "@/lib/money";
import { defaultChoice, PayColumns, PaymentStart, PaymentTabs, PayStep, PayTotal, type PaymentChoice } from "@/components/payment-choice";

const increments = [50_000, 100_000, 300_000, 500_000];

/** 대행사 포인트 충전: 가입비·크레딧 결제와 같은 결제수단 선택기를 쓴다 */
export function PointCheckout({ ready, gift: startWithGift = false, children }: { ready: boolean; gift?: boolean; children?: ReactNode }) {
  const [choice, setChoice] = useState<PaymentChoice>(startWithGift ? { ...defaultChoice, method: "gift_certificate" } : defaultChoice);
  const [input, setInput] = useState("");
  const [overLimit, setOverLimit] = useState(false);
  const amount = Number(input.replaceAll(",", ""));
  const valid = validPointCharge(amount);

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
      <PaymentTabs choice={choice} onChange={setChoice} />
      <PayColumns
        left={<>
          <PayStep step={1} title="충전 금액 선택" text="1P는 1원입니다. 충전한 포인트는 광고 등록에 쓸 수 있어요.">
            <div className="pay-box">
              <div className="pay-heading">
                <h3 className="pay-label">금액 더하기</h3>
                <button type="button" onClick={() => selectAmount("")}><RotateCcw size={14} aria-hidden />초기화</button>
              </div>
              <div className="pay-increments">
                {increments.map((won) => (
                  <button type="button" key={won} onClick={() => add(won)}>+{won / 10_000}만원</button>
                ))}
              </div>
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
              <div id="point-amount-help" className="pay-hint">
                {amount > POINT_CHARGE_MAX ? <p role="alert" className="text-red-700">1억 원을 초과할 수 없어요.</p>
                  : input && !valid ? <p role="alert" className="text-red-700">1,000원 이상, {POINT_CHARGE_UNIT.toLocaleString("ko-KR")}원 단위로 입력해 주세요.</p>
                  : overLimit ? <p role="alert" className="text-red-700">1억 원을 초과해 금액을 더하지 않았어요.</p>
                  : !ready ? "금액 버튼으로 미리 볼 수 있어요. 직접 입력과 결제는 할 수 없어요." : "1,000원 단위로 최대 1억 원까지 입력하세요."}
              </div>
            </div>
          </PayStep>
          <PayTotal label="총 결제 금액" amount={valid ? amount : 0} note={`충전 예정 ${formatPoint(valid ? amount : 0)}`} />
          {children}
        </>}
        right={<PaymentStart choice={choice} onChange={setChoice} amount={amount} action={chargePointsAction}
          ready={ready} valid={valid} fields={<input type="hidden" name="amount" value={valid ? amount : ""} />} />}
      />
    </section>
  );
}
