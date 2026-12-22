"use client";

import Link from "next/link";
import { Field, Input, Textarea } from "@/components/ui";
import { FieldError, FormMessage, SubmitButton, initialActionState, useFormActionState } from "@/components/form";
import { submitGuestInquiryAction } from "@/lib/actions/inquiry-actions";

export function GuestInquiryForm() {
  const [state, action] = useFormActionState(submitGuestInquiryAction, initialActionState);
  if (state.ok) {
    return (
      <div role="status" className="py-6 text-center">
        <p className="text-lg font-bold text-gray-900">문의를 접수했습니다</p>
        <p className="mt-2 text-sm text-gray-600">입력하신 이메일로 답변드리겠습니다.</p>
        <Link href="/" className="mt-5 inline-block text-sm font-semibold text-brand-purple hover:underline">홈으로 돌아가기</Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="이름" required>
          <Input name="name" autoComplete="name" maxLength={30} required />
          <FieldError state={state} name="name" />
        </Field>
        <Field label="답변받을 이메일" required>
          <Input name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
          <FieldError state={state} name="email" />
        </Field>
      </div>
      <Field label="문의 내용" required>
        <Textarea name="content" rows={7} minLength={5} maxLength={2000} placeholder="로그인 문제라면 가입한 이메일과 화면에 나온 안내를 함께 적어 주세요. 비밀번호는 적지 마세요." required />
        <FieldError state={state} name="content" />
      </Field>
      <div aria-hidden className="hidden">
        <input name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <div>
        <label className="flex items-start gap-2 text-sm text-gray-700">
          <input type="checkbox" name="agree_privacy" value="1" required className="mt-0.5 h-4 w-4 rounded border-gray-300" />
          <span>문의 답변을 위해 이름과 이메일을 수집하고 3년 동안 보관하는 데 동의합니다. <Link href="/privacy" target="_blank" className="font-semibold text-brand-purple underline">자세히 보기</Link></span>
        </label>
        <FieldError state={state} name="agree_privacy" />
      </div>
      <FormMessage state={state} />
      <SubmitButton size="lg" className="w-full">문의 보내기</SubmitButton>
    </form>
  );
}
