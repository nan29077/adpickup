"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useFormActionState } from "@/components/form";
import { signupAction } from "@/lib/actions/auth-actions";
import { FieldError, FormMessage, SubmitButton, initialActionState } from "@/components/form";
import { Card, Field, Input } from "@/components/ui";
function SignupForm() {
  const searchParams = useSearchParams();
  const lockedReferralCode = (searchParams.get("ref") || "").trim();
  // 추천인 링크 모드: ?ref=CODE가 있을 때
  const referralLinkMode = Boolean(lockedReferralCode);
  const [state, formAction] = useFormActionState(signupAction, initialActionState);
  // 필수 동의 (이용약관 · 개인정보 수집·이용 · 만 14세 이상)
  const [agree, setAgree] = useState({ terms: false, privacy: false, age: false });
  const allAgreed = agree.terms && agree.privacy && agree.age;

  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [emailVerified, setEmailVerified] = useState(false);
  const [emailMessage, setEmailMessage] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  async function requestCode() {
    if (!email) return setEmailMessage("이메일을 먼저 입력하세요.");
    setEmailBusy(true);
    setEmailVerified(false);
    try {
      const response = await fetch("/api/auth/email-verification/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = await response.json();
      setEmailMessage(result.message || result.error || "인증번호를 전송했습니다.");
    } catch {
      setEmailMessage("인증번호 발송 중 오류가 발생했습니다.");
    } finally {
      setEmailBusy(false);
    }
  }

  async function verifyCode() {
    setEmailBusy(true);
    try {
      const response = await fetch("/api/auth/email-verification/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const result = await response.json();
      setEmailVerified(Boolean(result.ok));
      setEmailMessage(result.ok ? "이메일 인증이 완료되었습니다." : result.error);
    } catch {
      setEmailMessage("인증 확인 중 오류가 발생했습니다.");
    } finally {
      setEmailBusy(false);
    }
  }

  return (
    <main className="sc-auth-page mx-auto flex min-h-screen max-w-lg flex-col justify-center px-5 py-10">
      <Link href="/" className="sc-auth-brand mb-6 justify-center text-center text-2xl font-black tracking-tight" aria-label="셀러클립 메인으로">
        <Image src="/images/brand/sellerclip-mark.svg" alt="SellerClip" width={52} height={52} priority className="sc-auth-brand-image" />
        <span>Seller</span><b>Clip</b>
      </Link>
      <Card>
        <h1 className="text-xl font-bold text-gray-900">회원가입</h1>
        <p className="mt-1 text-sm text-gray-500">이메일을 인증하고 멘토의 추천 코드를 입력해 주세요.</p>

        <form action={formAction} className="mt-6 space-y-5">
          <input type="hidden" name="role" value="creator" />

          <Field label="이름">
            <Input name="name" placeholder="이름" autoComplete="name" />
            <FieldError state={state} name="name" />
          </Field>

          <Field label="이메일">
            <div className="flex gap-2">
              <Input name="email" type="email" aria-label="이메일" value={email} disabled={emailVerified} onChange={(event) => { setEmail(event.target.value); setEmailVerified(false); }} placeholder="you@example.com" autoComplete="email" />
              {emailVerified && <input type="hidden" name="email" value={email} />}
              <button type="button" onClick={requestCode} disabled={emailBusy || emailVerified} className="shrink-0 rounded-xl bg-gray-900 px-4 text-sm font-bold text-white disabled:opacity-50">인증하기</button>
            </div>
            <FieldError state={state} name="email" />
          </Field>

          <Field label="인증번호">
            <div className="flex gap-2">
              <Input aria-label="인증번호" value={code} disabled={emailVerified} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" maxLength={6} placeholder="6자리 인증번호" />
              <button type="button" onClick={verifyCode} disabled={emailBusy || emailVerified || code.length !== 6} className="shrink-0 rounded-xl border border-violet-400 bg-violet-50 px-4 text-sm font-bold text-violet-800 disabled:opacity-50">확인</button>
            </div>
            {emailMessage && <p className={`mt-2 text-xs ${emailVerified ? "text-green-600" : "text-gray-500"}`}>{emailMessage}</p>}
          </Field>

          <Field label="비밀번호">
            <Input name="password" type="password" placeholder="8자 이상" autoComplete="new-password" />
            <FieldError state={state} name="password" />
          </Field>
          <Field label="비밀번호 확인">
            <Input name="password_confirm" type="password" placeholder="비밀번호를 다시 입력하세요" autoComplete="new-password" />
            <FieldError state={state} name="password_confirm" />
          </Field>

            <Field label="추천인(멘토) 코드 (필수)">
              <Input name="referral_code" defaultValue={lockedReferralCode} readOnly={referralLinkMode} required className={referralLinkMode ? "bg-gray-100" : undefined} placeholder="프로회원에게 받은 추천인 코드를 입력하세요" />
              {!referralLinkMode && <p className="mt-1 text-xs text-gray-500">크리에이터는 추천인 코드가 있어야 가입할 수 있습니다. 가입 후 가입비를 결제하면 프로회원이 됩니다.</p>}
              {referralLinkMode && <p className="mt-1 text-xs text-violet-700">공유받은 추천인 코드가 자동 적용되어 수정할 수 없습니다.</p>}
              <FieldError state={state} name="referral_code" />
            </Field>
          {/* 약관 동의 (필수) */}
          <fieldset className="space-y-2 rounded-xl border border-gray-200 bg-gray-50 p-3">
            <legend className="sr-only">약관 동의</legend>
            <label className="flex cursor-pointer items-center gap-2 border-b border-gray-200 pb-2 text-sm font-bold text-gray-800">
              <input
                type="checkbox"
                checked={allAgreed}
                onChange={(e) => setAgree({ terms: e.target.checked, privacy: e.target.checked, age: e.target.checked })}
                className="h-4 w-4 rounded border-gray-300 accent-violet-500"
              />
              아래 내용에 모두 동의합니다
            </label>
            {([
              ["terms", "agree_terms", "이용약관 동의 (필수)", "/terms"],
              ["privacy", "agree_privacy", "개인정보 수집·이용 동의 (필수)", "/privacy"],
              ["age", "agree_age", "만 14세 이상입니다 (필수)", null],
            ] as const).map(([key, name, label, href]) => (
              <div key={key} className="flex items-center justify-between gap-2 text-sm text-gray-700">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    name={name}
                    value="1"
                    required
                    checked={agree[key]}
                    onChange={(e) => setAgree((prev) => ({ ...prev, [key]: e.target.checked }))}
                    className="h-4 w-4 rounded border-gray-300 accent-violet-500"
                  />
                  {label}
                </label>
                {href && <Link href={href} target="_blank" className="shrink-0 text-xs font-semibold text-gray-500 underline">보기</Link>}
              </div>
            ))}
            <FieldError state={state} name="agree_terms" />
          </fieldset>

          <FormMessage state={state} />
          <SubmitButton className="w-full">회원가입 완료</SubmitButton>
          {!emailVerified && (
            <p className={`text-center text-xs ${state.message ? "text-red-500" : "text-gray-400"}`}>
              이메일 인증을 완료해야 회원가입할 수 있습니다.
            </p>
          )}
        </form>
        <p className="mt-5 text-center text-sm text-gray-500">이미 계정이 있으신가요? <Link href="/login" className="font-semibold text-violet-700 hover:underline">로그인</Link></p>
      </Card>
    </main>
  );
}

export default function SignupPage() {
  return <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm text-gray-400">불러오는 중...</div>}><SignupForm /></Suspense>;
}
