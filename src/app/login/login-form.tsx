"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { loginAction } from "@/lib/actions/auth-actions";
import { Field, Input } from "@/components/ui";
import { SubmitButton, FormMessage, FieldError, initialActionState, useFormActionState } from "@/components/form";

export function CampaignInput() {
  const id = useSearchParams().get("campaign");
  return id ? <input type="hidden" name="campaign_id" value={id}/> : null;
}

export function TestNotice() {
  return useSearchParams().has("unavailable")
    ? <p role="alert" className="mt-2 text-sm text-red-600">선택한 역할로 로그인할 수 있는 활성 테스트 계정이 없습니다.</p> : null;
}

function WithdrawnNotice() {
  return useSearchParams().has("withdrawn")
    ? <p role="status" className="mt-4 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700">탈퇴가 완료되었고 개인정보를 삭제했습니다. 이용해 주셔서 감사합니다.</p> : null;
}

export function LoginForm() {
  const [state, action] = useFormActionState(loginAction, initialActionState);
  return (
    <>
      <Suspense><WithdrawnNotice/></Suspense>
      <form action={action} className="mt-5 space-y-4">
        <Suspense><CampaignInput/></Suspense>
        <Field label="이메일">
          <Input name="email" type="email" placeholder="you@example.com" autoComplete="email" required />
          <FieldError state={state} name="email" />
        </Field>
        <Field label="비밀번호">
          <Input name="password" type="password" placeholder="비밀번호를 입력하세요" autoComplete="current-password" required />
          <FieldError state={state} name="password" />
        </Field>
        <FormMessage state={state} />
        <SubmitButton size="lg" className="w-full">로그인</SubmitButton>
      </form>
    </>
  );
}
