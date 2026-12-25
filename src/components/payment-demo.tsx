"use client";

import { createContext, useContext, useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { ArrowRight, CheckCircle2, Gift, Landmark, Ticket, X } from "lucide-react";
import { formatDateTime } from "@/lib/date";
import { formatKRW } from "@/lib/money";
import { giftKinds, isGiftKind } from "@/lib/payment/methods";
import { demoFlows, nextDemoStage, updateDemoOrder, type DemoChoice, type DemoOrder, type DemoStage } from "@/lib/payment/demo";
import { ModalShell } from "./modal-shell";
import { Button } from "./ui";

const methods = {
  bank: { Icon: Landmark, start: "가상계좌 결제 체험" },
  purchase: { Icon: Gift, start: "상품권 구매 체험" },
  pin: { Icon: Ticket, start: "상품권 PIN 사용 체험" },
};

const labels: Record<DemoStage, string> = {
  review: "결제 내용 확인", waiting: "계좌 발급 · 입금 대기", confirmed: "입금 확인",
  purchased: "상품권 구매", pin: "예시 PIN 확인", registered: "PIN 등록", used: "상품권 사용", cancelled: "체험 취소",
};
const actions: Partial<Record<DemoStage, string>> = {
  waiting: "예시 가상계좌 발급", confirmed: "입금 확인 체험하기", purchased: "예시 상품권 구매",
  pin: "예시 PIN 불러오기", registered: "예시 PIN 등록", used: "예시 상품권 사용하기",
};

function methodName({ mode, kind }: DemoChoice) {
  return mode === "bank" ? "가상계좌" : giftKinds[kind] + (mode === "pin" ? " · PIN" : " · 구매");
}

const DemoContext = createContext<((choice: DemoChoice) => void) | null>(null);

export function PaymentDemo({ disabled, ...choice }: DemoChoice & { disabled: boolean }) {
  const start = useContext(DemoContext);
  const { Icon, start: label } = methods[choice.mode];
  return <Button type="button" className="pay-submit" size="lg" disabled={disabled || !start} onClick={() => start?.(choice)}>
    {disabled ? "결제할 금액을 먼저 선택해 주세요" : <><Icon size={19} aria-hidden />{label}</>}
  </Button>;
}

function readHistory(key: string): DemoOrder[] {
  try {
    const rows: unknown = JSON.parse(sessionStorage.getItem(key) || "[]");
    if (!Array.isArray(rows)) return [];
    return rows.filter((r: DemoOrder) => r && Object.hasOwn(demoFlows, r.mode) && isGiftKind(r.kind) &&
      typeof r.id === "string" && /^[A-F0-9]{8}$/.test(r.id) && typeof r.item === "string" && r.item.length < 100 &&
      Number.isSafeInteger(r.amount) && r.amount > 0 && Number.isFinite(new Date(r.created).getTime()) &&
      (r.stage === "cancelled" || (demoFlows[r.mode] as readonly DemoStage[]).includes(r.stage))).slice(0, 20);
  } catch { return []; }
}

// 회원별·화면별로 이 탭에만 보관한다. 실제 계좌 번호와 상품권 번호는 받지 않는다.
export function PaymentDemoArea({ scope, children, enabled }: { scope: string; children: ReactNode; enabled: boolean }) {
  return enabled ? <DemoSession key={scope} scope={scope}>{children}</DemoSession> : children;
}

function DemoSession({ scope, children }: { scope: string; children: ReactNode }) {
  const key = "adpickup.demo.1." + scope;
  const [history, replace] = useReducer((_: DemoOrder[], rows: DemoOrder[]) => rows, []);
  const [order, setOrder] = useState<DemoOrder | null>(null);
  const [memoryOnly, setMemoryOnly] = useState(false);
  const list = useRef<HTMLElement>(null);
  useEffect(() => { replace(readHistory(key)); }, [key]);

  function start(choice: DemoChoice) {
    const id = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, "0").toUpperCase();
    setOrder({ ...choice, id, stage: "review", created: Date.now() });
  }

  function advance(cancel = false) {
    if (!order) return;
    const updated = updateDemoOrder(order, cancel);
    const rows = [updated, ...history.filter(r => r.id !== updated.id)].slice(0, 20);
    try { sessionStorage.setItem(key, JSON.stringify(rows)); } catch { setMemoryOnly(true); }
    replace(rows);
    setOrder(updated);
  }

  function showHistory() {
    setOrder(null);
    requestAnimationFrame(() => list.current?.focus());
  }

  return <DemoContext.Provider value={start}>
    {children}
    <section className="pay-demo-list" aria-label="결제 체험 내역" ref={list} tabIndex={-1}>
      <h2>결제 체험 내역</h2>
      <p className="pay-hint">{memoryOnly ? "이 화면을 떠나면 내역이 사라져요." : "이 탭에서 최근 20건을 확인할 수 있어요."} 실제 결제 내역과 잔액에는 반영되지 않아요.</p>
      {history.length === 0 ? <p className="pay-hint">아직 체험한 내역이 없어요.</p> : history.map(row => (
        <button key={row.id} type="button" onClick={() => setOrder(row)}>
          <span><b>{methodName(row)}</b><small>{formatDateTime(row.created, { dateStyle: "short", timeStyle: "short" })} · {row.id}</small></span>
          <span><b>{formatKRW(row.amount)}</b><small>{labels[row.stage]} · {nextDemoStage(row) ? "이어서 보기" : "상세 보기"}</small></span>
        </button>
      ))}
    </section>
    {order && <DemoDialog order={order} onClose={() => setOrder(null)} onAdvance={advance} onHistory={showHistory} />}
  </DemoContext.Provider>;
}

function DemoDialog({ order, onClose, onAdvance, onHistory }: {
  order: DemoOrder; onClose: () => void; onAdvance: (cancel?: boolean) => void; onHistory: () => void;
}) {
  const { mode, stage, id } = order;
  const next = nextDemoStage(order);
  const cancelled = stage === "cancelled";
  const flow: readonly DemoStage[] = demoFlows[mode];
  return <ModalShell label={methods[mode].start} onClose={onClose} panelClassName="pay-demo">
    <header><strong>결제 체험 · 실제 청구 없음</strong>
      <button type="button" onClick={onClose} aria-label="닫기"><X size={21} /></button>
    </header>
    <div aria-live="polite" aria-atomic="true">
      <h2>{!next && !cancelled && <CheckCircle2 aria-hidden />}{next ? labels[stage] : cancelled ? "체험을 취소했어요" : "결제 체험을 마쳤어요"}</h2>
      <dl className="pay-details">
        <div><dt>결제 항목</dt><dd>{order.item}</dd></div>
        <div><dt>결제 수단</dt><dd>{methodName(order)}</dd></div>
        <div><dt>체험 금액</dt><dd>{formatKRW(order.amount)}</dd></div>
      </dl>
      {stage === "review" && <p className="pay-waiting">{mode === "pin"
        ? "실제 상품권 번호 대신 체험용 PIN을 불러와 등록하고 사용해 보세요."
        : "실제 결제에서는 다음 단계에 PG사 결제창이 열려요. 여기서는 예시로 계속 진행합니다."}</p>}
      {stage === "waiting" && <div className="pay-waiting"><strong>체험 전용 계좌 · DEMO-BANK-{id}</strong>
        송금할 수 없는 예시 계좌예요. 입금 확인을 체험하거나 취소할 수 있어요.</div>}
      {(stage === "pin" || stage === "purchased") && <div className="pay-waiting">
        {stage === "purchased" && <p>체험용 상품권 · DEMO-GIFT-{id}</p>}
        <strong>예시 PIN · DEMO-PIN-{id}</strong>이 주문에만 쓰는 예시 PIN을 등록하세요.</div>}
      {stage === "registered" && <p className="pay-waiting">예시 PIN을 등록했어요. {giftKinds[order.kind]}을 이번 체험에 사용해 보세요.</p>}
      {!next && <div className="pay-waiting">
        <strong>{cancelled ? "취소된 체험" : flow.slice(1).map(s => labels[s]).join(" → ")}</strong>
        실제 청구나 상품권 사용은 없어요. 회원 등급과 잔액은 그대로 유지됩니다.
      </div>}
    </div>
    <div className="pay-actions">
      {next ? <>
        <Button type="button" size="lg" onClick={() => onAdvance()}>{actions[next]} <ArrowRight size={18} aria-hidden /></Button>
        {stage === "review" ? <Button type="button" variant="ghost" onClick={onClose}>취소하고 다시 선택</Button> : <>
          <Button type="button" variant="outline" onClick={onHistory}>체험 내역에서 이어보기</Button>
          <Button type="button" variant="ghost" onClick={() => onAdvance(true)}>체험 주문 취소</Button>
        </>}
      </> : <Button type="button" size="lg" onClick={onHistory}>체험 내역 확인</Button>}
    </div>
  </ModalShell>;
}
