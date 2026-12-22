"use client";

import { SubmitButton, FormMessage, initialActionState, useFormActionState } from "@/components/form";
import { withdrawMemberAction } from "@/lib/actions/admin-actions";
import type { WithdrawalCheck } from "@/lib/withdrawal";

/** 관리자: 회원 요청을 받아 탈퇴 처리 (개인정보 삭제, 되돌릴 수 없음) */
export function WithdrawMemberForm({ memberId, check }: { memberId: string; check: WithdrawalCheck }) {
  const [state, action] = useFormActionState(withdrawMemberAction, initialActionState);
  const work = check.blockers.filter((b) => b.kind === "work");
  const balance = check.blockers.filter((b) => b.kind === "balance");
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={memberId} />
      {[...check.blockers.map((b) => b.text), ...check.notices].map((text) => (
        <p key={text} className="text-xs text-amber-800">{text}</p>
      ))}
      {work.length === 0 && balance.length > 0 && (
        <label className="flex items-start gap-2 text-sm text-gray-700">
          <input type="checkbox" name="balance_settled" value="1" className="mt-0.5 h-4 w-4 rounded border-gray-300" />
          남은 수익을 회원과 따로 정산하기로 확인했습니다.
        </label>
      )}
      <SubmitButton size="sm" variant="danger" disabled={work.length > 0} confirmLabel="탈퇴 처리" confirmMessage={"이 회원을 탈퇴 처리할까요?\n이름, 이메일, 연락처와 채널 정보가 삭제되며 되돌릴 수 없습니다."}>
        탈퇴 처리와 개인정보 삭제
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
