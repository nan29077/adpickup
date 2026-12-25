"use client";

import { useState } from "react";
import { Check, RotateCcw, Sparkles } from "lucide-react";
import { Input } from "@/components/ui";
import { chargeCreditAction } from "@/lib/actions/credit-actions";
import { formatKRW } from "@/lib/money";
import type { AiShortsChargeProduct } from "@/lib/schema";
import { defaultChoice, PayColumns, PaymentStart, PaymentTabs, PayStep, PayTotal, type PaymentChoice } from "./payment-choice";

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
    <section className="pay-checkout">
      <PaymentTabs choice={choice} onChange={setChoice} />
      <PayColumns
        left={<>
          <PayStep step={1} title="충전 금액 선택" text="충전 상품을 고르거나 금액을 직접 입력하세요.">
            {products.length > 0 && (
              <div className="pay-items">
                {products.map(p => (
                  <button key={p.id} type="button" onClick={() => selectAmount(String(p.won))} aria-pressed={product?.id === p.id}>
                    <span className="pay-mark"><Check size={14} strokeWidth={3} aria-hidden /></span>
                    <span className="pay-tile"><Sparkles size={20} aria-hidden /></span>
                    <span className="pay-item-text">
                      <b>{Math.floor(p.won / wonPerCredit).toLocaleString("ko-KR")}크레딧</b>
                      <small>{p.bonus > 0 ? `보너스 ${p.bonus.toLocaleString("ko-KR")}크레딧 추가` : "AI 숏츠 제작 전용"}</small>
                    </span>
                    <span className="pay-price">{formatKRW(p.won)}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="pay-box">
              <div className="pay-heading">
                <h3 className="pay-label">금액 더하기</h3>
                <button type="button" onClick={() => selectAmount("")}><RotateCcw size={14} aria-hidden />초기화</button>
              </div>
              <div className="pay-increments">
                {increments.map(won => (
                  <button type="button" key={won} onClick={() => add(won)}>+{won / 10_000}만원</button>
                ))}
              </div>
              <div className="pay-custom">
                <label htmlFor="custom_won">직접 입력 (원)</label>
                <Input type="text" inputMode="numeric" id="custom_won" value={input}
                  autoComplete="off" aria-describedby="pay-amount-help"
                  aria-invalid={!!input && !valid}
                  onChange={event => {
                    const digits = event.target.value.replaceAll(",", "");
                    if (/^\d*$/.test(digits)) selectAmount(digits.replace(/^0+(?=\d)/, ""));
                  }}
                  maxLength={10} placeholder="1,000원부터" />
              </div>
              <div id="pay-amount-help" className="pay-hint">
                {overLimit || amount > maximum ? <p role="alert" className="text-red-700">100만원을 초과할 수 없어요.</p>
                  : input && !valid ? <p role="alert" className="text-red-700">1,000원 이상, 100원 단위로 입력해 주세요.</p>
                  : "100원 단위로 최대 100만원까지 입력하세요."}
              </div>
            </div>
          </PayStep>
          <PayTotal label="총 결제 금액" amount={valid ? amount : 0}
            note={`충전 예정 ${credit.toLocaleString("ko-KR")}크레딧${bonus > 0 ? ` (보너스 ${bonus.toLocaleString("ko-KR")} 포함)` : ""}`} />
        </>}
        right={<PaymentStart purpose="credit_charge" credits={credit} choice={choice} onChange={setChoice} amount={amount} action={chargeCreditAction}
          item={`AI 숏츠 · ${credit.toLocaleString("ko-KR")}크레딧`}
          ready={ready} valid={valid} blockedReason={blockedReason}
          notes={["크레딧은 AI 숏츠 제작에만 쓸 수 있고 현금으로 출금할 수 없어요.", "보너스 크레딧부터 먼저 사용돼요."]}
          fields={product
            ? <input type="hidden" name="product_id" value={product.id} />
            : <input type="hidden" name="custom_won" value={valid ? amount : ""} />} />}
      />
    </section>
  );
}
