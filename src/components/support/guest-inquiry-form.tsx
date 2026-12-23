"use client";

import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { Field, Input, LinkButton, Textarea } from "@/components/ui";
import { FieldError, FormMessage, SubmitButton, initialActionState, useFormActionState } from "@/components/form";
import { submitGuestInquiryAction } from "@/lib/actions/inquiry-actions";

export function GuestInquiryForm() {
  const [state, action] = useFormActionState(submitGuestInquiryAction, initialActionState);
  if (state.ok) {
    return (
      <div role="status" className="py-6 text-center">
        <CircleCheck size={44} className="mx-auto mb-4 text-brand-purple" aria-hidden />
        <p className="text-xl font-bold">문의를 접수했습니다</p>
        <p className="mt-2 text-sm text-[var(--muted)]">입력하신 이메일로 답변드리겠습니다.</p>
        <LinkButton href="/" size="lg" className="mt-6">홈으로 돌아가기</LinkButton>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="이름" required>
          <Input name="name" autoComplete="name" maxLength={30} required />
          <FieldError state={state} name="name" />
        </Field>
        <Field label="답변받을 이메일" required>
          <Input name="email" type="email" autoComplete="email" maxLength={254} placeholder="you@example.com" required />
          <FieldError state={state} name="email" />
        </Field>
      </div>
      <Field label="문의 내용" hint="5자 이상, 2,000자 이내로 입력해 주세요." required>
        <Textarea name="content" rows={7} minLength={5} maxLength={2000} placeholder="로그인 문제라면 가입한 이메일과 화면에 나온 안내를 함께 적어 주세요. 비밀번호는 적지 마세요." required />
        <FieldError state={state} name="content" />
      </Field>
      <div aria-hidden className="hidden">
        <input name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <div>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-[var(--canvas)] p-4 text-sm leading-6 text-gray-700">
          <input type="checkbox" name="agree_privacy" value="1" required className="mt-0.5 h-5 w-5 shrink-0 rounded accent-brand-purple" />
          <span>문의 답변을 위해 이름과 이메일을 수집하고 3년 동안 보관하는 데 동의합니다. <Link href="/privacy" target="_blank" className="font-semibold text-brand-purple underline">자세히 보기</Link></span>
        </label>
        <FieldError state={state} name="agree_privacy" />
      </div>
      <FormMessage state={state} />
      <SubmitButton size="lg" className="w-full sm:ml-auto sm:flex sm:w-auto">문의 보내기</SubmitButton>
    </form>
  );
}
