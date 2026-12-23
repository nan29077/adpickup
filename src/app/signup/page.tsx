"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useFormActionState } from "@/components/form";
import { signupAction } from "@/lib/actions/auth-actions";
import { FieldError, FormMessage, SubmitButton, initialActionState } from "@/components/form";
import { Field, Input } from "@/components/ui";
import { BusinessFields } from "@/components/agency/business-fields";

function SignupForm() {
  const searchParams = useSearchParams();
  const lockedReferralCode = (searchParams.get("ref") || "").trim();
  // 추천인 링크 모드: ?ref=CODE가 있을 때
  const referralLinkMode = Boolean(lockedReferralCode);
  // 추천 링크로 들어오면 크리에이터 가입만 가능하다
  const [agency, setAgency] = useState(!referralLinkMode && searchParams.get("type") === "agency");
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
    <>
        {agency && <style>{".sc-auth-fee{display:none}"}</style>}
        {!referralLinkMode && (
          <div role="group" aria-label="가입 유형" className="mt-4 grid grid-cols-2 gap-2">
            {([[false, "크리에이터", "광고를 수행하고 수익 받기"], [true, "대행사", "포인트로 광고 등록하기"]] as const).map(([value, label, hint]) => (
              <button key={label} type="button" aria-pressed={agency === value} onClick={() => setAgency(value)}
                className={`rounded-xl border p-3 text-left transition ${agency === value ? "border-brand-purple bg-violet-50" : "border-gray-200 bg-white hover:border-violet-300"}`}>
                <span className={`block text-sm font-bold ${agency === value ? "text-brand-purple" : "text-gray-800"}`}>{label}</span>
                <span className="mt-0.5 block break-keep text-xs text-gray-500">{hint}</span>
              </button>
            ))}
          </div>
        )}
        <p className="mt-5 text-sm text-gray-500">{agency ? "가입비 없이 바로 이용할 수 있어요. 이메일을 인증해 주세요." : referralLinkMode ? "추천인 코드가 적용됐어요. 이메일을 인증해 주세요." : "이메일을 인증하고 추천인 코드를 입력해 주세요."}</p>

        <form action={formAction} className="mt-6 space-y-5">
          <input type="hidden" name="role" value={agency ? "agency" : "creator"} />

          <Field label={agency ? "업체명" : "이름"}>
            <Input name="name" placeholder={agency ? "업체명" : "이름"} autoComplete={agency ? "organization" : "name"} />
            <FieldError state={state} name="name" />
          </Field>

          <Field label="이메일" htmlFor="signup-email">
            <div className="sc-auth-code">
              <Input name="email" type="email" id="signup-email" value={email} disabled={emailVerified} readOnly={emailBusy} onChange={(event) => { setEmail(event.target.value); setEmailVerified(false); }} placeholder="you@example.com" autoComplete="email" />
              {emailVerified && <input type="hidden" name="email" value={email} />}
              <button type="button" onClick={requestCode} disabled={emailBusy || emailVerified}>{emailVerified ? "인증 완료" : "인증하기"}</button>
            </div>
            <FieldError state={state} name="email" />
          </Field>

          <Field label="인증번호" htmlFor="signup-code">
            <div className="sc-auth-code">
              <Input id="signup-code" value={code} disabled={emailVerified} readOnly={emailBusy} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6자리 숫자" />
              <button type="button" onClick={verifyCode} disabled={emailBusy || emailVerified || code.length !== 6}>확인</button>
            </div>
            {emailMessage && <p role="status" className={`mt-2 text-sm ${emailVerified ? "text-green-700" : "text-gray-500"}`}>{emailMessage}</p>}
          </Field>

          <Field label="비밀번호">
            <Input name="password" type="password" placeholder="8자 이상" autoComplete="new-password" />
            <FieldError state={state} name="password" />
          </Field>
          <Field label="비밀번호 확인">
            <Input name="password_confirm" type="password" placeholder="비밀번호를 다시 입력하세요" autoComplete="new-password" />
            <FieldError state={state} name="password_confirm" />
          </Field>

            {agency && <BusinessFields state={state} />}
            {!agency && <Field label="추천인(멘토) 코드 (필수)">
              <Input name="referral_code" defaultValue={lockedReferralCode} readOnly={referralLinkMode} required className={referralLinkMode ? "bg-gray-100" : undefined} placeholder="멘토의 추천인 코드" />
              {!referralLinkMode && <p className="mt-1 text-xs text-gray-500">프로회원이나 운영자에게 받은 코드를 입력해 주세요.</p>}
              {referralLinkMode && <p className="mt-1 text-xs text-violet-700">공유받은 추천인 코드가 자동 적용되어 수정할 수 없습니다.</p>}
              <FieldError state={state} name="referral_code" />
            </Field>}
          {/* 약관 동의 (필수) */}
          <fieldset className="rounded-xl border p-3">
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
          <SubmitButton size="lg" className="w-full">회원가입 완료</SubmitButton>
          {!emailVerified && (
            <p className={`text-center text-xs ${state.message ? "text-red-600" : "text-gray-500"}`}>
              이메일 인증을 완료해야 회원가입할 수 있습니다.
            </p>
          )}
        </form>
        <div className="sc-auth-links">이미 계정이 있으신가요? <Link href="/login">로그인</Link></div>
    </>
  );
}

export default function SignupPage() {
  return <Suspense fallback={<p className="py-8 text-center text-sm text-gray-500">불러오는 중...</p>}><SignupForm /></Suspense>;
}
