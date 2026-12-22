"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ArrowUpRight, Film, ShieldCheck, UserRound } from "lucide-react";
import { loginAction, testLoginAdmin, testLoginCreator, testLoginStarter } from "@/lib/actions/auth-actions";
import { Field, Input } from "@/components/ui";
import { SubmitButton, FormMessage, FieldError, initialActionState, useFormActionState } from "@/components/form";

const accounts = process.env.NODE_ENV === "development" ? [
  { label: "프로 크리에이터", hint: "캠페인 참여와 수익 관리", action: testLoginCreator, Icon: Film },
  { label: "일반 크리에이터", hint: "가입 직후와 프로 전환", action: testLoginStarter, Icon: UserRound },
  { label: "최고관리자", hint: "일거리 등록, 선발, 검수와 정산", action: testLoginAdmin, Icon: ShieldCheck },
] : [];

function CampaignInput() {
  const id = useSearchParams().get("campaign");
  return id ? <input type="hidden" name="campaign_id" value={id}/> : null;
}

function TestNotice() {
  return useSearchParams().has("unavailable")
    ? <p role="alert" className="mt-2 text-sm text-red-600">선택한 테스트 계정이 없거나 비활성 상태입니다.</p> : null;
}

function WithdrawnNotice() {
  return useSearchParams().has("withdrawn")
    ? <p role="status" className="mb-4 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700">탈퇴가 완료되었고 개인정보를 삭제했습니다. 이용해 주셔서 감사합니다.</p> : null;
}

export default function LoginPage() {
  const [state, action] = useFormActionState(loginAction, initialActionState);
  return (
    <main className="sc-auth-page mx-auto flex min-h-screen max-w-[500px] flex-col justify-center px-5 py-10">
      <Link href="/" aria-label="셀러클립 홈" className="sc-site-logo mx-auto mb-7 text-[28px]">SellerClip</Link>
      <section className="rounded-3xl border border-gray-100 bg-white p-6 shadow-[0_16px_60px_#3525870d] sm:p-8">
        <h1 className="mb-5 text-[25px] font-extrabold tracking-tight">로그인</h1>
        <Suspense><WithdrawnNotice/></Suspense>
        <form action={action} className="space-y-4">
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
          <SubmitButton className="h-12 w-full">로그인</SubmitButton>
        </form>
        <div className="mt-5 flex items-center justify-center gap-4 text-sm text-gray-500">
          <Link href="/forgot-password">비밀번호 찾기</Link><span aria-hidden className="text-gray-200">|</span>
          <Link href="/signup" className="font-semibold text-brand-purple">회원가입</Link>
        </div>
        {accounts.length > 0 && (
          <div className="mt-6 border-t border-slate-100 pt-5">
            <h2 className="text-base font-bold">계정별 테스트 로그인</h2>
            <Suspense><TestNotice /></Suspense>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {accounts.map(({label,hint,action,Icon}) => (
                <form key={label} action={action} className="last:col-span-2">
                  <Suspense><CampaignInput/></Suspense>
                  <button type="submit" className="group h-full w-full rounded-xl border border-[#eceaf9] bg-[#f9f8ff] p-3 text-left transition hover:border-violet-400 hover:bg-violet-50">
                    <span className="flex items-center gap-1.5 text-[13px] font-bold tracking-tight text-slate-800 sm:text-sm">
                      <Icon size={16} className="shrink-0 text-brand-purple" />{label}
                      <ArrowUpRight size={14} className="ml-auto hidden text-slate-400 group-hover:text-brand-purple sm:block" />
                    </span>
                    <span className="mt-1 block break-keep text-[11px] text-slate-500 sm:text-xs">{hint}</span>
                  </button>
                </form>
              ))}
            </div>
          </div>
        )}
      </section>
      <nav aria-label="약관 및 정책" className="mt-6 flex justify-center gap-4 text-xs text-gray-500">
        <Link href="/terms">이용약관</Link><Link href="/privacy">개인정보처리방침</Link><Link href="/refund">환불정책</Link><Link href="/contact">문의하기</Link>
      </nav>
    </main>
  );
}
