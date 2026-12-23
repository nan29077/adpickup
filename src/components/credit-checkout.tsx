"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { SubmitButton } from "@/components/form";
import { Input } from "@/components/ui";
import { chargeCreditAction } from "@/lib/actions/credit-actions";
import { formatKRW } from "@/lib/money";
import type { AiShortsChargeProduct } from "@/lib/schema";
import { ChoiceFields, defaultChoice, PaymentNotice, PaymentSelector, type PaymentChoice } from "./payment-choice";

const increments = [50_000, 100_000, 300_000, 500_000];
const maximum = 1_000_000;

export function CreditCheckout({ products, wonPerCredit, ready, blockedReason, giftSelected }: {
  giftSelected?: boolean;
  products: AiShortsChargeProduct[];
  wonPerCredit: number;
  ready: boolean;
  blockedReason?: string;
}) {
  const [choice, setChoice] = useState<PaymentChoice>(giftSelected ? { ...defaultChoice, method: "gift_certificate" } : defaultChoice);
  const [input, setInput] = useState("");
  const [overLimit, setOverLimit] = useState(false);
  const amount = Number(input);
  const valid = Number.isSafeInteger(amount) && amount >= 1000 && amount <= maximum && amount % 100 === 0;
  const product = valid ? products.find(p => p.won === amount) : undefined;
  const bonus = Math.max(0, Math.floor(product?.bonus ?? 0));
  const credit = valid ? Math.floor(amount / wonPerCredit) + bonus : 0;
  const gift = choice.method === "gift_certificate";
  const pin = gift && choice.giftMode === "pin";

  function selectAmount(value: string) {
    setInput(value);
    setOverLimit(false);
  }

  function add(increment: number) {
    if (amount + increment > maximum) {
      setOverLimit(true);
      return;
    }
    selectAmount(String(amount + increment));
  }

  return (
    <div className="pay-credit">
      <div className="pay-credit-method">
        <h2 className="text-lg font-bold">크레딧 충전</h2>
        <p className="pay-hint">충전한 크레딧은 AI 숏츠 제작에만 쓸 수 있어요. 보너스부터 사용되며 현금으로 출금할 수 없어요.</p>
        <PaymentSelector choice={choice} onChange={setChoice} />
        {pin && (ready ? <p className="pay-hint">금액을 선택한 뒤 결제 단계에서 주문용 테스트 PIN을 입력해 주세요.</p> :
          <label className="pay-label">보유 상품권 PIN 번호
            <Input className="mt-2" disabled placeholder="결제 준비 중" />
          </label>)}
        <PaymentNotice ready={ready} blockedReason={blockedReason} />
      </div>

      <div className="pay-credit-amount">
        <div className="pay-heading">
          <h3 className="pay-label">{gift && !pin ? "상품권 구매 금액" : "충전 금액 선택"}</h3>
          <button type="button" onClick={() => selectAmount("")}>초기화</button>
        </div>
        <div className="pay-increments">
          {increments.map(won => (
            <button type="button" key={won} onClick={() => add(won)}>+ {formatKRW(won)}</button>
          ))}
        </div>
        <p className="pay-hint">누를 때마다 금액이 더해져요. 한 번에 최대 100만원까지 충전할 수 있어요.</p>
        <div className="pay-custom">
          <label htmlFor="custom_won">직접 입력 (원)</label>
          <Input type="text" inputMode="numeric" id="custom_won" value={input}
            disabled={!ready} autoComplete="off" aria-describedby="pay-amount-help"
            aria-invalid={!!input && !valid}
            onChange={event => {
              const digits = event.target.value.replaceAll(",", "");
              if (/^\d*$/.test(digits)) selectAmount(digits.replace(/^0+(?=\d)/, ""));
            }}
            maxLength={10} placeholder={ready ? "1,000원부터" : "입력 불가"} />
        </div>
        <div id="pay-amount-help" className="pay-hint">
          {overLimit || amount > maximum ? <p role="alert" className="text-red-700">100만원을 초과할 수 없어요.</p>
            : input && !valid ? <p role="alert" className="text-red-700">1,000원 이상, 100원 단위로 입력해 주세요.</p>
            : !ready ? "금액 버튼으로 미리 볼 수 있어요. 직접 입력과 결제는 할 수 없어요." : "1,000원 이상, 100원 단위로 입력해 주세요."}
        </div>

        {products.length > 0 && <>
          <h3 className="pay-label mt-4">크레딧 충전 상품</h3>
          <div className="pay-products">
            {products.map(p => (
              <button key={p.id} type="button" onClick={() => selectAmount(String(p.won))} aria-pressed={product?.id === p.id}>
                <strong>{formatKRW(p.won)}</strong>
                <span>{Math.floor(p.won / wonPerCredit).toLocaleString("ko-KR")}크레딧</span>
                {p.bonus > 0 && <b>+ {p.bonus.toLocaleString("ko-KR")} 보너스</b>}
              </button>
            ))}
          </div>
        </>}

        <div className="pay-total" aria-live="polite">
          <span>{gift && !pin ? "총 구매 금액" : "총 결제 금액"}</span>
          <strong>{formatKRW(valid ? amount : 0)}</strong>
          <small>충전 예정 {credit.toLocaleString("ko-KR")}크레딧{bonus > 0 && ` (보너스 ${bonus.toLocaleString("ko-KR")} 포함)`}</small>
        </div>
        <form action={ready ? chargeCreditAction : undefined}>
          <ChoiceFields choice={choice} />
          {product
            ? <input type="hidden" name="product_id" value={product.id} />
            : <input type="hidden" name="custom_won" value={valid ? amount : ""} />}
          <SubmitButton size="lg" className="w-full" disabled={!ready || !valid}>
            {!ready ? "현재 충전할 수 없어요" : !gift ? "가상계좌 결제 단계로" : pin ? "테스트 PIN 입력 단계로" : "상품권 구매 단계로"}
            {ready && <ArrowRight size={17} />}
          </SubmitButton>
        </form>
      </div>
    </div>
  );
}
