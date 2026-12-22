"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useFormActionState } from "@/components/form";
import { signupAction } from "@/lib/actions/auth-actions";
import { FieldError, FormMessage, SubmitButton, initialActionState } from "@/components/form";
import { Card, Field, Input, Select } from "@/components/ui";
import { IconMegaphone, IconVideo } from "@/components/icons";

type Role = "creator" | "advertiser";
type AdvertiserType = "execution_company" | "agency" | "";

const ROLE_CARDS = [
  { value: "creator" as const, Icon: IconVideo, title: "숏폼 크리에이터", desc: "영상 제작과 배포로 수익을 시작해요." },
  { value: "advertiser" as const, Icon: IconMegaphone, title: "광고주", desc: "숏폼으로 브랜드를 알리세요." },
];

function SignupForm() {
  const searchParams = useSearchParams();
  const lockedReferralCode = (searchParams.get("ref") || "").trim();
  const urlRole = searchParams.get("role") as Role | null;
  // 추천인 링크 모드: ?ref=CODE가 있을 때
  const referralLinkMode = Boolean(lockedReferralCode);
  // 대행사 추천인 링크: ?ref=CODE&role=advertiser
  const isAgencyReferralLink = referralLinkMode && urlRole === "advertiser";

  const [state, formAction] = useFormActionState(signupAction, initialActionState);
  // 역할: 대행사 추천인 링크이면 advertiser 고정, ?role=advertiser이면 advertiser로 시작
  const [role, setRole] = useState<Role>(
    isAgencyReferralLink || urlRole === "advertiser" ? "advertiser" : "creator"
  );
  // 광고주 유형: 대행사 추천인 링크이면 agency 고정, 아니면 ?type= 값(실행사/대행사 가입 버튼)으로 미리 선택
  const urlType = searchParams.get("type");
  const [advertiserType, setAdvertiserType] = useState<AdvertiserType>(
    isAgencyReferralLink
      ? "agency"
      : urlRole === "advertiser" && (urlType === "agency" || urlType === "execution_company")
        ? urlType
        : ""
  );
  // 대행사가 추천인 없음을 선택했는지
  const [noReferral, setNoReferral] = useState(false);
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
        <p className="mt-1 text-sm text-gray-500">회원 유형을 선택하고 이메일 인증을 완료해 주세요.</p>

        <form action={formAction} className="mt-6 space-y-5">
          <div>
            <p className="mb-2 text-xs font-semibold text-gray-600">회원 유형</p>
            <div className="grid grid-cols-2 gap-3">
              {ROLE_CARDS.map(({ value, Icon, title, desc }) => {
                const selected = role === value;
                // 대행사 추천인 링크: 크리에이터 선택 비활성 / 일반 크리에이터 추천인 링크: 광고주 선택 비활성
                const disabled = isAgencyReferralLink ? value === "creator" : (referralLinkMode && value === "advertiser");
                return (
                  <button key={value} type="button" disabled={disabled} onClick={() => { setRole(value); setAdvertiserType(""); setNoReferral(false); }}
                    className={`rounded-xl border-2 p-4 text-left transition ${selected ? "border-violet-400 bg-violet-50" : "border-gray-200 bg-white"} ${disabled ? "cursor-not-allowed opacity-40" : "hover:border-violet-300"}`}>
                    <span className={`mb-2 flex h-9 w-9 items-center justify-center rounded-lg ${selected ? "bg-violet-600 text-white" : "bg-gray-100 text-gray-500"}`}><Icon size={18} /></span>
                    <span className="block text-sm font-bold text-gray-900">{title}</span>
                    <span className="mt-1 block text-xs text-gray-500">{desc}</span>
                  </button>
                );
              })}
            </div>
            <input type="hidden" name="role" value={role} />
          </div>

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

          {role === "advertiser" && (
            <Field label="광고주 유형">
              {isAgencyReferralLink ? (
                // 대행사 추천인 링크로 진입 → 대행사 고정
                <>
                  <input type="hidden" name="advertiser_type" value="agency" />
                  <div className="rounded-xl border border-gray-200 bg-gray-100 px-4 py-2.5 text-sm text-gray-700 font-semibold">대행사</div>
                  <p className="mt-1 text-xs text-violet-700">추천인 링크를 통해 대행사로 가입이 진행됩니다.</p>
                </>
              ) : (
                <Select name="advertiser_type" value={advertiserType} onChange={(e) => { setAdvertiserType(e.target.value as AdvertiserType); setNoReferral(false); }}>
                  <option value="" disabled>선택하세요</option>
                  <option value="execution_company">실행사</option>
                  <option value="agency">대행사</option>
                </Select>
              )}
              <FieldError state={state} name="advertiser_type" />
            </Field>
          )}

          {/* 크리에이터 추천인 코드 */}
          {role === "creator" && (
            <Field label="추천인(멘토) 코드 (필수)">
              <Input name="referral_code" defaultValue={lockedReferralCode} readOnly={referralLinkMode} required className={referralLinkMode ? "bg-gray-100" : undefined} placeholder="프로회원에게 받은 추천인 코드를 입력하세요" />
              {!referralLinkMode && <p className="mt-1 text-xs text-gray-500">크리에이터는 추천인 코드가 있어야 가입할 수 있습니다. 가입 후 가입비를 결제하면 프로회원이 됩니다.</p>}
              {referralLinkMode && <p className="mt-1 text-xs text-violet-700">공유받은 추천인 코드가 자동 적용되어 수정할 수 없습니다.</p>}
              <FieldError state={state} name="referral_code" />
            </Field>
          )}

          {/* 대행사 추천인 코드 */}
          {role === "advertiser" && advertiserType === "agency" && (
            <Field label="실행사 추천인 코드">
              {isAgencyReferralLink ? (
                // 추천인 링크로 진입 → 코드 고정, 수정 불가
                <>
                  <Input name="referral_code" defaultValue={lockedReferralCode} readOnly className="bg-gray-100" />
                  <p className="mt-1 text-xs text-violet-700">실행사의 추천인 코드가 자동 적용되어 수정할 수 없습니다.</p>
                </>
              ) : (
                // 직접 가입 → 코드 입력 또는 추천인 없음 선택
                <>
                  {!noReferral && (
                    <Input
                      name="referral_code"
                      placeholder="실행사 추천인 코드를 입력하세요"
                      disabled={noReferral}
                    />
                  )}
                  {noReferral && <input type="hidden" name="no_referral_agency" value="true" />}
                  <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm text-gray-600 select-none">
                    <input
                      type="checkbox"
                      checked={noReferral}
                      onChange={(e) => setNoReferral(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300 accent-violet-500"
                    />
                    추천인 없음 (추천인 코드 없이 가입)
                  </label>
                  {!noReferral && <p className="mt-1 text-xs text-gray-400">실행사로부터 추천인 코드를 받으셨다면 위에 입력하세요.</p>}
                </>
              )}
              <FieldError state={state} name="referral_code" />
            </Field>
          )}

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
