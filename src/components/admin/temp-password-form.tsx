"use client";

import { SubmitButton, FormMessage, initialActionState, useFormActionState } from "@/components/form";
import { issueTempPasswordAction } from "@/lib/actions/admin-actions";

/** 관리자: 회원 임시 비밀번호 발급 (결과는 이 화면에서 한 번만 보인다) */
export function TempPasswordForm({ memberId }: { memberId: string }) {
  const [state, action] = useFormActionState(issueTempPasswordAction, initialActionState);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={memberId} />
      <SubmitButton size="sm" variant="outline" confirmMessage={"이 회원의 비밀번호를 임시 비밀번호로 바꿀까요?\n기존 비밀번호는 더 이상 쓸 수 없고, 로그인된 기기는 모두 로그아웃됩니다."}>
        임시 비밀번호 발급
      </SubmitButton>
      {state.message && (
        <div className="select-all break-all font-mono">
          <FormMessage state={state} />
        </div>
      )}
    </form>
  );
}
