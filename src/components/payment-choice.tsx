"use client";

import { Gift, Landmark, Receipt, ShoppingBag } from "lucide-react";
import { giftKinds, type GiftKind, type GiftMode, type PaymentMethod } from "@/lib/payment/methods";
import "./payment-choice.css";

export interface PaymentChoice {
  method: PaymentMethod;
  giftMode: GiftMode;
  giftKind: GiftKind;
}

export const defaultChoice: PaymentChoice = {
  method: "virtual_account", giftMode: "purchase", giftKind: "lotte",
};

export function ChoiceFields({ choice }: { choice: PaymentChoice }) {
  return <>
    <input type="hidden" name="method" value={choice.method} />
    {choice.method === "gift_certificate" && <>
      <input type="hidden" name="gift_mode" value={choice.giftMode} />
      <input type="hidden" name="gift_kind" value={choice.giftKind} />
    </>}
  </>;
}

export function PaymentSelector({ choice, onChange, locked = false }: {
  choice: PaymentChoice;
  onChange: (next: PaymentChoice) => void;
  locked?: boolean;
}) {
  const gift = choice.method === "gift_certificate";
  return (
    <div className="pay-selector">
      <div role="group" aria-label="결제 수단" className="pay-methods">
        <button type="button" aria-pressed={!gift} disabled={locked}
          onClick={() => onChange({ ...choice, method: "virtual_account" })}>
          <Landmark size={18} aria-hidden />가상계좌 입금
        </button>
        <button type="button" aria-pressed={gift} disabled={locked}
          onClick={() => onChange({ ...choice, method: "gift_certificate" })}>
          <Gift size={18} aria-hidden />상품권 충전
        </button>
      </div>
      {gift && <>
        <div role="group" aria-labelledby="gift-mode-title">
          <h3 className="pay-label" id="gift-mode-title">상품권 충전 방법</h3>
          <div className="pay-gift-modes">
            <button type="button" aria-pressed={choice.giftMode === "purchase"}
              onClick={() => onChange({ ...choice, giftMode: "purchase" })}>
              <ShoppingBag size={20} aria-hidden />
              상품권 구매
              <small>구매 후 충전</small>
            </button>
            <button type="button" aria-pressed={choice.giftMode === "pin"}
              onClick={() => onChange({ ...choice, giftMode: "pin" })}>
              <Receipt size={20} aria-hidden />
              보유 상품권
              <small>PIN 등록 후 충전</small>
            </button>
          </div>
        </div>
        <div className="pay-gift-kinds" role="radiogroup" aria-labelledby="gift-kind-title">
          <h3 className="pay-label" id="gift-kind-title">상품권 종류 선택</h3>
          {(Object.keys(giftKinds) as GiftKind[]).map(kind => (
            <label key={kind}>
              <input type="radio" name="gift-kind-choice" value={kind} checked={choice.giftKind === kind}
                onChange={() => onChange({ ...choice, giftKind: kind })} />
              {giftKinds[kind]}
            </label>
          ))}
        </div>
      </>}
    </div>
  );
}

export function PaymentNotice({ ready, blockedReason }: { ready: boolean; blockedReason?: string }) {
  return (
    <div className="pay-notice" role="status">
      <b>{ready ? "개발 전용 모의 결제" : "결제 미리보기"}</b>
      <p>{blockedReason || (ready
        ? "실제 결제나 상품권 발급은 이루어지지 않아요."
        : "온라인 결제를 준비 중입니다. 결제 수단을 미리 살펴볼 수 있어요.")}</p>
      <p>실제 송금이나 상품권 번호 입력은 하지 마세요.</p>
    </div>
  );
}
