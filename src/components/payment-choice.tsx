"use client";

import { useActionState, useState, type ReactNode } from "react";
import { ArrowRight, CircleHelp, Gift, Landmark, ShoppingCart, Ticket, X } from "lucide-react";
import Link from "next/link";
import { giftKinds, isGiftKind, type GiftKind, type GiftMode, type PaymentMethod } from "@/lib/payment/methods";
import { formatKRW } from "@/lib/money";
import { SubmitButton } from "@/components/form";
import { ModalShell } from "@/components/modal-shell";
import { Button, Select } from "@/components/ui";
import { saveCheckoutOrderAction } from "@/lib/actions/checkout-order-actions";
import type { OrderPurpose } from "@/lib/schema";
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
    { method: "virtual_account", Icon: Landmark, title: "가상계좌 결제", text: "계좌 발급과 입금 확인" },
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
export function BankGuide({ orderOnly = false }: { orderOnly?: boolean }) {
  if (orderOnly) return <ol className="pay-flow">
    <li><b>테스트 가상계좌 발급</b><span>금액을 확인하면 주문 전용 계좌번호가 발급돼요.</span></li>
    <li><b>입금 대기</b><span>계좌번호를 복사하거나 주문을 취소할 수 있어요. 24시간 후 만료돼요.</span></li>
    <li><b>모의 입금 확인</b><span>실제 송금 없이 입금을 확인하고 가상계좌 내역에서 조회하세요.</span></li>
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
      <li>{ready ? "실제 송금이나 상품권 번호 입력은 하지 마세요." : "주문서 저장만으로는 비용이 청구되지 않습니다."}</li>
      {blockedReason && <li>{blockedReason}</li>}
      {notes.map(note => <li key={note}>{note}</li>)}
    </ul>
  );
}

const giftNotes = ["상품권 PIN 번호는 대소문자를 구분하지 않아요.", "사용이 끝난 상품권은 다시 쓸 수 없어요."];

function OrderReview({ choice, purpose, amount, credits, item, disabled, children }: {
  choice: PaymentChoice; purpose: OrderPurpose; amount: number; credits?: number;
  item: string; disabled: boolean; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [state, save, pending] = useActionState(saveCheckoutOrderAction, { ok: false });
  const close = () => { if (!pending) setOpen(false); };
  const method = choice.method === "virtual_account" ? "가상계좌"
    : giftKinds[choice.giftKind] + (choice.giftMode === "purchase" ? " · 구매" : " · 보유 PIN 사용");
  return <>
    <Button type="button" className="pay-submit" size="lg" disabled={disabled} onClick={() => setOpen(true)}>
      {disabled ? "결제할 금액을 먼저 선택해 주세요" : children}
    </Button>
    {open && <ModalShell label="주문서 확인" onClose={close} panelClassName="pay-review">
      <header><strong>결제 전</strong>
        <button type="button" onClick={close} disabled={pending} aria-label="닫기"><X size={21} /></button>
      </header>
      <h2>주문서 확인</h2>
      <dl className="pay-details">
        <div><dt>결제 항목</dt><dd>{item}</dd></div>
        <div><dt>결제 수단</dt><dd>{method}</dd></div>
        <div><dt>주문 금액</dt><dd>{formatKRW(amount)}</dd></div>
      </dl>
      <p className="pay-waiting">{choice.method === "gift_certificate"
        ? "주문서를 저장하면 상품권 모의 결제로 이어집니다. 실제 청구 없이 주문 전용 테스트 PIN으로 진행합니다."
        : "테스트 전용 계좌번호를 발급합니다. 실제 송금은 불가능하며 모의 입금 확인은 잔액이나 회원 등급에 반영되지 않습니다."}</p>
      <form className="pay-actions" action={save}>
        <ChoiceFields choice={choice} />
        <input type="hidden" name="purpose" value={purpose} />
        <input type="hidden" name="amount" value={amount} />
        {credits !== undefined && <input type="hidden" name="credits" value={credits} />}
        {state.message && <p role="alert" className="text-sm text-red-700">{state.message}</p>}
        <SubmitButton size="lg" disabled={disabled || pending}>
          {choice.method === "virtual_account" ? "테스트 가상계좌 발급" : choice.giftMode === "purchase" ? "저장 후 상품권 구매" : "저장 후 PIN 입력"}
        </SubmitButton>
        <Button type="button" variant="ghost" disabled={pending} onClick={close}>다시 선택</Button>
      </form>
    </ModalShell>}
  </>;
}

/** 주문을 만들기 전 화면의 결제 방법 단계. 버튼을 누르면 고른 수단으로 주문 화면이 열린다. */
export function PaymentStart({ purpose, credits, choice, onChange, amount, item, fields, action, ready, valid = true, locked = false, blockedReason, notes }: {
  choice: PaymentChoice;
  onChange: (next: PaymentChoice) => void;
  amount: number;
  purpose: OrderPurpose;
  credits?: number;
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
    ? <OrderReview choice={{ ...choice, giftMode }} purpose={purpose} item={item}
        credits={credits} amount={amount} disabled={disabled}>
        {icon}{choice.method === "virtual_account" ? "가상계좌로 계속" : giftMode === "purchase" ? "상품권 구매로 계속" : "PIN 번호 입력하기"}
        {!icon && <ArrowRight size={18} aria-hidden />}
      </OrderReview>
    : <form action={action}>
      <ChoiceFields choice={{ ...choice, giftMode }} />
      {fields}
      <SubmitButton size="lg" className="pay-submit" disabled={disabled}>
        {valid ? <>{icon}{label}{!icon && <ArrowRight size={18} aria-hidden />}</> : "결제할 금액을 먼저 선택해 주세요"}
      </SubmitButton>
    </form>;

  if (choice.method === "virtual_account") {
    return (
      <PayStep step={2} title={ready ? "가상계좌로 입금하기" : "가상계좌 결제"} text={ready ? "계좌를 발급받아 입금하면 결제가 끝나요." : "가상계좌로 결제할 주문 내용을 확인하세요."}>
        <div className="pay-box">
          <BankGuide orderOnly={!ready} />
          {start("purchase", "가상계좌로 결제하기")}
        </div>
        <PaymentNotice ready={ready} blockedReason={blockedReason} notes={notes} />
      </PayStep>
    );
  }
  return <>
    <PayStep step={2} title="상품권 구매" text={ready ? "구매할 상품권을 고르면 결제 금액만큼 구매해 바로 사용해요." : "상품권을 고르고 모의 구매를 확인하면 주문 전용 테스트 PIN이 발급돼요."}>
      <div className="pay-box">
        <GiftKindSelect choice={choice} onChange={onChange} locked={locked} />
        <div className="pay-line"><span>구매 금액</span><b>{formatKRW(valid ? amount : 0)}</b></div>
        {start("purchase", "상품권 구매하기", <ShoppingCart size={19} aria-hidden />)}
      </div>
    </PayStep>
    <PayStep step={3} title="상품권 사용하기" text={ready ? "이미 가진 상품권은 다음 화면에서 PIN 번호를 입력해 사용해요." : "보유 상품권은 구매 단계를 건너뛰고 주문서 저장 후 테스트 PIN을 등록하세요."}>
      <div className="pay-box">
        <div className="pay-line"><span>사용할 상품권</span><b>{giftKinds[choice.giftKind]}</b></div>
        {start("pin", "PIN 번호 입력하기", <Ticket size={19} aria-hidden />)}
      </div>
      <PaymentNotice ready={ready} blockedReason={blockedReason} notes={ready ? [...giftNotes, ...(notes ?? [])] : notes} />
    </PayStep>
  </>;
}

/** 제목 오른쪽의 이용 안내 버튼과 안내 창 */
export function PaymentGuide({ orderOnly = false }: { orderOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  return <>
    <Button type="button" variant="outline" onClick={() => setOpen(true)}><CircleHelp size={18} aria-hidden />결제 이용 안내</Button>
    {open && (
      <ModalShell label="결제 이용 안내" onClose={() => setOpen(false)} panelClassName="pay-guide">
        <header>
          <h2>결제 이용 안내</h2>
          <button type="button" aria-label="닫기" onClick={() => setOpen(false)}><X size={20} /></button>
        </header>
        {orderOnly ? <dl>
          <dt>결제 수단 선택</dt>
          <dd>가상계좌, 상품권 구매, 보유 상품권 사용 중 한 가지를 선택하세요.</dd>
          <dt>테스트 가상계좌</dt>
          <dd>주문 정보를 확인하고 계좌번호를 발급받으세요. 실제 송금은 불가능합니다. 발급 후 24시간 안에 모의 입금을 확인하거나 주문을 취소할 수 있어요. 만료 후에는 새 주문으로 재발급하세요.</dd>
          <dt>상품권 PIN 등록과 사용</dt>
          <dd>상품권 모의 구매 후 또는 보유 상품권 선택 후 주문 전용 테스트 PIN을 입력하세요. PIN 등록 후 상품권 사용을 확인하면 주문 내역에 기록됩니다. 실제 상품권 번호는 입력하지 마세요.</dd>
          <dt>주문 내역과 취소</dt>
          <dd>주문 내역에서 진행 중인 주문을 취소하거나 가상계좌와 상품권의 처리 내역을 다시 확인할 수 있어요.</dd>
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
