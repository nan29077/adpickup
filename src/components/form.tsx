"use client";

import * as React from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui";
import { ModalShell } from "@/components/modal-shell";

// 서버 액션 표준 반환 타입
export type ActionState = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
};

export const initialActionState: ActionState = { ok: false };

// ---------------------------------------------------------------------------
// React 19 부터 <form action={함수}> 제출이 끝나면 폼 입력값이 자동으로 초기화된다.
// 예전(React 18)처럼 입력값을 그대로 두기 위해, 제출 직전 입력값을 기억했다가 초기화 직후(레이아웃 단계) 되돌린다.
// 사용법은 React 의 useActionState 와 같다: const [state, formAction, pending] = useFormActionState(serverAction, initial)
// ---------------------------------------------------------------------------
let lastSubmittedForm: HTMLFormElement | null = null;
let submitListenerInstalled = false;
function installSubmitListener() {
  if (submitListenerInstalled || typeof document === "undefined") return;
  submitListenerInstalled = true;
  // React 가 액션을 실행하기 전에(문서 캡처 단계) 어떤 폼이 제출됐는지 기록한다
  document.addEventListener("submit", (e) => {
    if (e.target instanceof HTMLFormElement) lastSubmittedForm = e.target;
  }, true);
}

type Snapshot = Array<{ el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement; value: string; checked: boolean }>;

function snapshotForm(form: HTMLFormElement): Snapshot {
  const out: Snapshot = [];
  for (const el of Array.from(form.elements)) {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) continue;
    if (el instanceof HTMLInputElement && (el.type === "file" || el.type === "hidden" || el.type === "submit" || el.type === "button")) continue;
    out.push({ el, value: el.value, checked: el instanceof HTMLInputElement ? el.checked : false });
  }
  return out;
}

function restoreForm(snapshot: Snapshot) {
  for (const { el, value, checked } of snapshot) {
    if (!el.isConnected) continue;
    if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
      if (el.checked !== checked) el.checked = checked;
    } else if (el.value !== value) {
      el.value = value;
    }
  }
}

export function useFormActionState<S>(
  action: (state: Awaited<S>, formData: FormData) => S | Promise<S>,
  initialState: Awaited<S>
): [state: Awaited<S>, dispatch: (formData: FormData) => void, isPending: boolean] {
  React.useEffect(installSubmitListener, []);
  const snapshotRef = React.useRef<Snapshot | null>(null);
  const [state, dispatch, pending] = React.useActionState(async (prev: Awaited<S>, formData: FormData) => {
    const form = lastSubmittedForm;
    lastSubmittedForm = null;
    snapshotRef.current = form ? snapshotForm(form) : null;
    return action(prev, formData);
  }, initialState);
  // 액션이 끝나 상태가 바뀐 커밋 직후(자동 초기화가 일어난 다음) 입력값을 되돌린다
  React.useLayoutEffect(() => {
    const snap = snapshotRef.current;
    if (!snap || pending) return;
    snapshotRef.current = null;
    restoreForm(snap);
  }, [state, pending]);
  return [state, dispatch, pending];
}

/** 저장에 성공하면 입력칸을 비운다 (오류일 때는 입력값 유지). 돌려준 ref 를 form 에 연결한다 */
export function useResetOnSuccess(state: ActionState) {
  const ref = React.useRef<HTMLFormElement>(null);
  React.useEffect(() => {
    const form = ref.current;
    if (!state.ok || !form) return;
    // KeepFormValues 가 앱 전체의 reset 을 취소하므로, 이번 한 번만 허용 표시를 붙인다
    form.setAttribute("data-allow-reset", "");
    form.reset();
    form.removeAttribute("data-allow-reset");
  }, [state]);
  return ref;
}

/** 폼 제출 버튼 - pending 시 로딩 표시. confirmMessage 를 주면 제출 전에 확인 창을 띄운다. */
export function SubmitButton({
  children,
  variant = "primary",
  size = "md",
  className,
  confirmMessage,
  confirmLabel = "확인",
  successMessage,
  disabled = false,
}: {
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  className?: string;
  confirmMessage?: string;
  confirmLabel?: string;
  /** 제출 처리가 끝나면 화면 하단에 잠시 띄울 안내 (예: "저장되었습니다") */
  successMessage?: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  const wasPending = React.useRef(false);
  const [toast, setToast] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (pending) { wasPending.current = true; return; }
    if (wasPending.current && successMessage) {
      wasPending.current = false;
      // 서버가 오류 안내(?tone=error)로 돌려보낸 경우에는 "저장되었습니다"를 띄우지 않는다
      if (new URLSearchParams(window.location.search).get("tone") === "error") return;
      setToast(successMessage);
      const t = window.setTimeout(() => setToast(null), 2500);
      return () => window.clearTimeout(t);
    }
    wasPending.current = false;
  }, [pending, successMessage]);
  const ref = React.useRef<HTMLButtonElement>(null);
  const confirmedRef = React.useRef(false);
  const [asking, setAsking] = React.useState(false);

  const onClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!confirmMessage) return;
    if (confirmedRef.current) { confirmedRef.current = false; return; }
    e.preventDefault();
    // 빠뜨린 필수 입력이 있으면 확인 창보다 먼저 알려 준다
    const form = e.currentTarget.form;
    if (form && !form.noValidate && !form.reportValidity()) return;
    setAsking(true);
  };
  const proceed = () => {
    setAsking(false);
    const btn = ref.current;
    const form = btn?.form;
    if (!btn || !form) return;
    // 버튼의 name/value 가 함께 전송되도록 해당 버튼으로 제출.
    // requestSubmit 은 click 이벤트를 만들지 않으므로 확인 플래그가 필요 없다(다음 클릭 때 다시 확인 창이 뜬다).
    if (typeof form.requestSubmit === "function") {
      form.requestSubmit(btn);
    } else {
      confirmedRef.current = true; // 구형 브라우저: click() 이 onClick 을 한 번 통과하도록
      btn.click();
    }
  };

  return (
    <>
      <Button ref={ref} type="submit" variant={variant} size={size} className={className} disabled={pending || disabled} onClick={onClick}>
        {pending ? "처리 중..." : children}
      </Button>
      {toast && (
        <div role="status" className="fixed bottom-24 left-1/2 z-[310] w-max max-w-[90vw] -translate-x-1/2 whitespace-normal rounded-xl bg-[var(--ink)] px-5 py-2.5 text-sm font-semibold text-white shadow-lg lg:bottom-8">
          ✓ {toast}
        </div>
      )}
      {asking && confirmMessage && (
        <ConfirmDialog message={confirmMessage} confirmLabel={confirmLabel} danger={variant === "danger"} onCancel={() => setAsking(false)} onConfirm={proceed} />
      )}
    </>
  );
}

/** 확인 대화상자 (브라우저 기본 confirm 대신 사용하는 화면 내 모달) */
export function ConfirmDialog({
  message,
  confirmLabel = "확인",
  cancelLabel = "취소",
  danger,
  onConfirm,
  onCancel,
}: {
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <ModalShell alert label="확인" onClose={onCancel} panelClassName="rounded-2xl bg-white p-5 text-left">
      <p className="whitespace-pre-line text-[15px] leading-relaxed">{message}</p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>{cancelLabel}</Button>
        <Button type="button" variant={danger ? "danger" : "primary"} onClick={onConfirm}>{confirmLabel}</Button>
      </div>
    </ModalShell>
  );
}

/** 액션 결과 메시지 (성공/실패) */
export function FormMessage({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return (
    <div
      role={state.ok ? "status" : "alert"}
      className={
        state.ok
          ? "rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700"
          : "rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700"
      }
    >
      {state.message}
    </div>
  );
}

/** 필드별 에러 표시 */
export function FieldError({
  state,
  name,
}: {
  state: ActionState;
  name: string;
}) {
  const err = state.fieldErrors?.[name];
  if (!err) return null;
  return <p className="mt-1 text-xs text-red-500">{err}</p>;
}
