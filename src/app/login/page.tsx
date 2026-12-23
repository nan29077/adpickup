"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ArrowUpRight, Building2, Film, ShieldCheck, UserRound } from "lucide-react";
import { loginAction, testLoginAdmin, testLoginAgency, testLoginCreator, testLoginStarter } from "@/lib/actions/auth-actions";
import { Field, Input } from "@/components/ui";
import { AccountPage } from "@/components/marketing/account-page";
import { SubmitButton, FormMessage, FieldError, initialActionState, useFormActionState } from "@/components/form";

const accounts = process.env.NODE_ENV === "development" ? [
  { label: "프로 크리에이터", hint: "캠페인 참여와 수익 관리", action: testLoginCreator, Icon: Film },
  { label: "일반 크리에이터", hint: "가입 직후와 프로 전환", action: testLoginStarter, Icon: UserRound },
  { label: "광고주(대행사)", hint: "포인트 충전과 광고 등록", action: testLoginAgency, Icon: Building2 },
  { label: "최고관리자", hint: "캠페인 등록, 선발, 검수와 정산", action: testLoginAdmin, Icon: ShieldCheck },
] : [];

function CampaignInput() {
  const id = useSearchParams().get("campaign");
  return id ? <input type="hidden" name="campaign_id" value={id}/> : null;
}

function TestNotice() {
  return useSearchParams().has("unavailable")
    ? <p role="alert" className="mt-2 text-sm text-red-600">선택한 역할로 로그인할 수 있는 활성 테스트 계정이 없습니다.</p> : null;
}

function WithdrawnNotice() {
  return useSearchParams().has("withdrawn")
    ? <p role="status" className="mt-4 rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700">탈퇴가 완료되었고 개인정보를 삭제했습니다. 이용해 주셔서 감사합니다.</p> : null;
}

export default function LoginPage() {
  const [state, action] = useFormActionState(loginAction, initialActionState);
  return (
    <AccountPage title="로그인">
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
        <div className="sc-auth-links">
          <Link href="/forgot-password">비밀번호 찾기</Link>
          <Link href="/contact">문의하기</Link>
          <Link href="/signup">회원가입</Link>
        </div>
        {accounts.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-5">
            <h2 className="text-base font-bold">계정별 테스트 로그인</h2>
            <Suspense><TestNotice /></Suspense>
            <div className="mt-3 grid gap-2 min-[400px]:grid-cols-2">
              {accounts.map(({label,hint,action,Icon}) => (
                <form key={label} action={action}>
                  <Suspense><CampaignInput/></Suspense>
                  <button type="submit" className="group h-full w-full rounded-xl border border-[#eceaf9] bg-[#f9f8ff] p-3 text-left transition hover:border-violet-400 hover:bg-violet-50">
                    <span className="flex items-center gap-1.5 text-[13px] font-bold tracking-tight text-slate-800 sm:text-sm">
                      <Icon size={16} className="shrink-0 text-brand-purple" />{label}
                      <ArrowUpRight size={14} className="ml-auto shrink-0 text-slate-400 group-hover:text-brand-purple" />
                    </span>
                    <span className="mt-1 block break-keep text-xs text-slate-500">{hint}</span>
                  </button>
                </form>
              ))}
            </div>
          </div>
        )}
    </AccountPage>
  );
}
