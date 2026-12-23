"use client";

import { SubmitButton, initialActionState, useFormActionState } from "@/components/form";
import { revealSsnAction } from "@/lib/actions/admin-actions";

/** 관리자: 출금 건의 주민등록번호 전체 보기 (열람 시 감사 로그 기록) */
export function SsnReveal({ payoutId, masked }: { payoutId: string; masked: string }) {
  const [state, action] = useFormActionState(revealSsnAction, initialActionState);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={payoutId} />
      <span className={`font-mono text-xs ${state.ok ? "select-all font-bold text-gray-900" : "text-gray-500"}`}>
        {state.ok ? state.message : masked}
      </span>
      {!state.ok && (
        <SubmitButton size="sm" variant="outline" confirmMessage={"원천징수 신고를 위해 주민등록번호 전체를 볼까요?\n열람 기록이 감사 로그에 남습니다."}>
          전체 보기
        </SubmitButton>
      )}
      {!state.ok && state.message && <span className="text-[11px] text-red-600">{state.message}</span>}
    </form>
  );
}
