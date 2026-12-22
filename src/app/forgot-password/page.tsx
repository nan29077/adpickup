"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Card, Field, Input } from "@/components/ui";
import { SubmitButton, FormMessage, FieldError, useFormActionState } from "@/components/form";
import { requestPasswordResetAction, resetPasswordAction, type PasswordResetState } from "@/lib/actions/password-reset-actions";

const initial: PasswordResetState = { ok: false };

export default function ForgotPasswordPage() {
  const [requestState, requestAction] = useFormActionState(requestPasswordResetAction, initial);
  const [resetState, resetAction] = useFormActionState(resetPasswordAction, initial);
  const done = resetState.step === "done";
  const codeStep = !done && (requestState.step === "code" || resetState.step === "code");
  const email = resetState.email || requestState.email || "";
  // 가장 최근에 끝난 요청(인증번호 받기 / 비밀번호 변경)의 안내를 보여 준다
  const [last, setLast] = useState<"request" | "reset">("request");
  useEffect(() => { if (requestState.message) setLast("request"); }, [requestState]);
  useEffect(() => { if (resetState.message) setLast("reset"); }, [resetState]);

  return (
    <main className="sc-auth-page mx-auto flex min-h-screen max-w-lg flex-col justify-center px-5 py-10">
      <Link href="/" className="sc-auth-brand mb-6 justify-center text-center text-2xl font-black tracking-tight" aria-label="셀러클립 메인으로">
        <Image src="/images/brand/sellerclip-mark.svg" alt="SellerClip" width={52} height={52} priority className="sc-auth-brand-image" />
        <span>Seller</span><b>Clip</b>
      </Link>
      <Card>
        <h1 className="text-lg font-bold text-gray-900">비밀번호 재설정</h1>
        {done ? (
          <div className="mt-4 space-y-4">
            <FormMessage state={resetState} />
            <Link href="/login" className="block rounded-xl bg-brand-purple px-4 py-3 text-center text-sm font-bold text-white">로그인하러 가기</Link>
          </div>
        ) : !codeStep ? (
          <form action={requestAction} className="mt-4 space-y-4">
            <p className="text-sm text-gray-500">가입한 이메일을 입력하면 비밀번호를 바꿀 수 있는 6자리 인증번호를 보내 드립니다.</p>
            <Field label="이메일">
              <Input name="email" type="email" placeholder="you@example.com" autoComplete="email" required />
              <FieldError state={requestState} name="email" />
            </Field>
            <FormMessage state={requestState} />
            <SubmitButton className="w-full">인증번호 받기</SubmitButton>
          </form>
        ) : (
          <form action={resetAction} className="mt-4 space-y-4">
            <FormMessage state={last === "reset" ? resetState : requestState} />
            <input type="hidden" name="email" value={email} />
            <p className="text-sm text-gray-500"><b className="text-gray-800">{email}</b> 로 받은 인증번호와 새 비밀번호를 입력하세요. 인증번호는 10분 동안 유효합니다.</p>
            <Field label="인증번호">
              <Input name="code" inputMode="numeric" pattern="\d{6}" maxLength={6} placeholder="6자리 숫자" autoComplete="one-time-code" required />
              <FieldError state={resetState} name="code" />
            </Field>
            <Field label="새 비밀번호" hint="8자 이상">
              <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
              <FieldError state={resetState} name="password" />
            </Field>
            <Field label="새 비밀번호 확인">
              <Input name="password_confirm" type="password" autoComplete="new-password" required />
              <FieldError state={resetState} name="password_confirm" />
            </Field>
            <SubmitButton className="w-full">비밀번호 변경</SubmitButton>
          </form>
        )}
        {codeStep && (
          <form action={requestAction} className="mt-3 text-center">
            <input type="hidden" name="email" value={email} />
            <button type="submit" className="text-xs font-semibold text-gray-500 underline">인증번호 다시 받기</button>
          </form>
        )}
        <p className="mt-5 text-center text-sm text-gray-500">
          <Link href="/login" className="font-semibold text-brand-purple hover:underline">로그인으로 돌아가기</Link>
        </p>
        <p className="mt-2 text-center text-xs text-gray-400">메일이 오지 않으면 스팸함을 확인한 뒤 <Link href="/contact" className="font-semibold text-brand-purple underline">문의하기</Link>로 알려 주세요.</p>
      </Card>
    </main>
  );
}
