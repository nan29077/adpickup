"use client";

import { useState, type ReactNode } from "react";
import { ArrowRight, CircleHelp, Gift, Landmark, ShoppingCart, Ticket, X } from "lucide-react";
import Link from "next/link";
import { giftKinds, isGiftKind, type GiftKind, type GiftMode, type PaymentMethod } from "@/lib/payment/methods";
import { formatKRW } from "@/lib/money";
import { SubmitButton } from "@/components/form";
import { ModalShell } from "@/components/modal-shell";
import { Button, Select } from "@/components/ui";
import { PaymentDemo } from "./payment-demo";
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

/** 화면 맨 위의 결제 수단 탭 */
export function PaymentTabs({ choice, onChange, locked = false }: {
  choice: PaymentChoice;
  onChange: (next: PaymentChoice) => void;
  locked?: boolean;
}) {
  const tabs = [
    { method: "virtual_account", Icon: Landmark, title: "가상계좌 결제", text: "발급받은 계좌로 입금해 결제" },
    { method: "gift_certificate", Icon: Gift, title: "상품권 결제", text: "구매하거나 보유 PIN으로 결제" },
  ] as const;
  return (
    <div role="group" aria-label="결제 수단" className="pay-tabs">
      {tabs.map(({ method, Icon, title, text }) => (
        <button key={method} type="button" aria-pressed={choice.method === method} disabled={locked}
          onClick={() => onChange({ ...choice, method })}>
          <Icon size={30} strokeWidth={1.8} aria-hidden />
          <span><b>{title}</b><small>{text}</small></span>
        </button>
      ))}
    </div>
  );
}

/** 번호가 붙은 결제 단계 */
export function PayStep({ step, title, text, children }: { step: number; title: string; text?: ReactNode; children: ReactNode }) {
  return (
    <section className="pay-step">
      <header>
        <span aria-hidden>{step}</span>
        <div><h2>{title}</h2>{text && <p>{text}</p>}</div>
      </header>
      {children}
    </section>
  );
}

/** 탭 아래를 왼쪽(결제할 내용)과 오른쪽(결제 방법)으로 나눈다. 좁은 화면에서는 위아래로 놓인다. */
export function PayColumns({ left, right }: { left: ReactNode; right: ReactNode }) {
  return <div className="pay-columns"><div>{left}</div><div>{right}</div></div>;
}

export function PayTotal({ label, amount, note }: { label: string; amount: number; note?: ReactNode }) {
  return (
    <div className="pay-total" aria-live="polite" aria-atomic="true">
      <span>{label}</span>
      <strong>{formatKRW(amount)}</strong>
      {note && <small>{note}</small>}
    </div>
  );
}

export function GiftKindSelect({ choice, onChange, locked }: {
  choice: PaymentChoice;
  onChange: (next: PaymentChoice) => void;
  locked?: boolean;
}) {
  return (
    <label className="pay-gift-kind">
      <span className="pay-label">상품권 종류 선택</span>
      <span>
        <Gift size={20} aria-hidden />
        <Select value={choice.giftKind} disabled={locked}
          onChange={event => { if (isGiftKind(event.target.value)) onChange({ ...choice, giftKind: event.target.value }); }}>
          {Object.entries(giftKinds).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
        </Select>
      </span>
    </label>
  );
}

/** 가상계좌 결제 순서 */
export function BankGuide({ demo = false }: { demo?: boolean }) {
  if (demo) return <ol className="pay-flow">
    <li><b>결제 내용 확인</b><span>선택한 항목과 금액을 확인해요.</span></li>
    <li><b>예시 계좌 확인</b><span>실제 송금 없이 입금 대기 화면을 살펴봐요.</span></li>
    <li><b>입금 확인 체험</b><span>결제 내역이나 잔액은 달라지지 않아요.</span></li>
  </ol>;
  return (
    <ol className="pay-flow">
      <li><b>계좌 발급</b><span>이 주문에만 쓰는 계좌를 발급해요.</span></li>
      <li><b>24시간 안에 입금</b><span>기한이 지나면 새로 발급받아야 해요.</span></li>
      <li><b>입금 확인 후 반영</b><span>확인이 끝나면 바로 이용할 수 있어요.</span></li>
    </ol>
  );
}

export function PaymentNotice({ ready, blockedReason, notes = [] }: { ready: boolean; blockedReason?: string; notes?: string[] }) {
  return (
    <ul className="pay-notice">
      <li><b>{ready ? "실제 금액은 청구되지 않아요." : "결제 체험 · 실제 청구 없음"}</b> 실제 송금이나 상품권 번호 입력은 하지 마세요.</li>
      {blockedReason && <li>{blockedReason}</li>}
      {notes.map(note => <li key={note}>{note}</li>)}
    </ul>
  );
}

const giftNotes = ["상품권 PIN 번호는 대소문자를 구분하지 않아요.", "사용이 끝난 상품권은 다시 쓸 수 없어요."];

/** 주문을 만들기 전 화면의 결제 방법 단계. 버튼을 누르면 고른 수단으로 주문 화면이 열린다. */
export function PaymentStart({ choice, onChange, amount, item, fields, action, ready, valid = true, locked = false, blockedReason, notes }: {
  choice: PaymentChoice;
  onChange: (next: PaymentChoice) => void;
  amount: number;
  item: string;
  fields?: ReactNode;
  action: (data: FormData) => void | Promise<void>;
  ready: boolean;
  valid?: boolean;
  locked?: boolean;
  blockedReason?: string;
  notes?: string[];
}) {
  const disabled = !valid || locked;
  const start = (giftMode: GiftMode, label: string, icon?: ReactNode) => !ready
    ? <PaymentDemo mode={choice.method === "virtual_account" ? "bank" : giftMode}
        kind={choice.giftKind} item={item} amount={amount} disabled={disabled} />
    : <form action={action}>
      <ChoiceFields choice={{ ...choice, giftMode }} />
      {fields}
      <SubmitButton size="lg" className="pay-submit" disabled={disabled}>
        {valid ? <>{icon}{label}{!icon && <ArrowRight size={18} aria-hidden />}</> : "결제할 금액을 먼저 선택해 주세요"}
      </SubmitButton>
    </form>;

  if (choice.method === "virtual_account") {
    return (
      <PayStep step={2} title={ready ? "가상계좌로 입금하기" : "가상계좌 결제 체험"} text={ready ? "계좌를 발급받아 입금하면 결제가 끝나요." : "예시 계좌로 입금 확인까지 체험해 보세요."}>
        <div className="pay-box">
          <BankGuide demo={!ready} />
          {start("purchase", "가상계좌로 결제하기")}
        </div>
        <PaymentNotice ready={ready} blockedReason={blockedReason} notes={notes} />
      </PayStep>
    );
  }
  return <>
    <PayStep step={2} title="상품권 구매" text={ready ? "구매할 상품권을 고르면 결제 금액만큼 구매해 바로 사용해요." : "상품권을 고르고 구매부터 사용까지 체험해 보세요."}>
      <div className="pay-box">
        <GiftKindSelect choice={choice} onChange={onChange} locked={locked} />
        <div className="pay-line"><span>구매 금액</span><b>{formatKRW(valid ? amount : 0)}</b></div>
        {start("purchase", "상품권 구매하기", <ShoppingCart size={19} aria-hidden />)}
      </div>
    </PayStep>
    <PayStep step={3} title="상품권 사용하기" text={ready ? "이미 가진 상품권은 다음 화면에서 PIN 번호를 입력해 사용해요." : "예시 PIN으로 상품권 사용 과정을 확인해 보세요."}>
      <div className="pay-box">
        <div className="pay-line"><span>사용할 상품권</span><b>{giftKinds[choice.giftKind]}</b></div>
        {start("pin", "PIN 번호 입력하기", <Ticket size={19} aria-hidden />)}
      </div>
      <PaymentNotice ready={ready} blockedReason={blockedReason} notes={ready ? [...giftNotes, ...(notes ?? [])] : notes} />
    </PayStep>
  </>;
}

/** 제목 오른쪽의 이용 안내 버튼과 안내 창 */
export function PaymentGuide({ demo = false }: { demo?: boolean }) {
  const [open, setOpen] = useState(false);
  return <>
    <Button type="button" variant="outline" onClick={() => setOpen(true)}><CircleHelp size={18} aria-hidden />결제 이용 안내</Button>
    {open && (
      <ModalShell label="결제 이용 안내" onClose={() => setOpen(false)} panelClassName="pay-guide">
        <header>
          <h2>결제 이용 안내</h2>
          <button type="button" aria-label="닫기" onClick={() => setOpen(false)}><X size={20} /></button>
        </header>
        {demo ? <dl>
          <dt>결제 체험 · 실제 청구 없음</dt>
          <dd>결제 과정을 미리 살펴보세요. 체험 후에도 회원 등급과 잔액은 바뀌지 않아요.</dd>
          <dt>가상계좌</dt>
          <dd>예시 계좌로 입금 대기와 확인 단계를 체험해요. 송금할 필요가 없어요.</dd>
          <dt>상품권 구매와 PIN 사용</dt>
          <dd>상품권 종류를 고르고 예시 상품권을 구매하거나 체험용 PIN을 적용해 보세요.</dd>
          <dt>다시 선택하기</dt>
          <dd>체험 창을 닫고 다른 결제 수단을 선택하세요. 이 탭의 체험 내역에서 주문을 이어가거나 취소할 수 있어요.</dd>
        </dl> : <dl>
          <dt>가상계좌</dt>
          <dd>주문마다 계좌를 하나 발급해요. 발급 후 24시간 안에 표시된 금액을 입금해 주세요.</dd>
          <dt>상품권 구매</dt>
          <dd>상품권 종류를 고르면 결제 금액만큼 구매해 이 주문에 바로 사용해요.</dd>
          <dt>보유 상품권</dt>
          <dd>가지고 있는 상품권의 PIN 번호를 주문 화면에 입력해 사용해요.</dd>
          <dt>취소와 변경</dt>
          <dd>결제가 승인되기 전에는 주문 화면에서 취소하거나 결제 수단을 바꿀 수 있어요. 승인된 뒤에는 환불정책을 따라요.</dd>
        </dl>}
        <nav aria-label="결제 정책">
          <Link href="/refund" target="_blank">환불정책</Link>
          <Link href="/terms" target="_blank">이용약관</Link>
          <Link href="/contact">문의하기</Link>
        </nav>
      </ModalShell>
    )}
  </>;
}
