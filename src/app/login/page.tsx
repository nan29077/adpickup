import Link from "next/link";
import { headers } from "next/headers";
import { Suspense } from "react";
import { ArrowUpRight, Building2, Film, ShieldCheck, UserRound } from "lucide-react";
import { testLoginAdmin, testLoginAgency, testLoginCreator, testLoginStarter } from "@/lib/actions/auth-actions";
import { isLocalPreview } from "@/lib/preview-host";
import { AccountPage } from "@/components/marketing/account-page";
import { CampaignInput, LoginForm, TestNotice } from "./login-form";

const accounts = [
  { label: "프로 크리에이터", hint: "캠페인 참여와 수익 관리", action: testLoginCreator, Icon: Film },
  { label: "일반 크리에이터", hint: "가입 직후와 프로 전환", action: testLoginStarter, Icon: UserRound },
  { label: "광고주(대행사)", hint: "포인트 충전과 광고 등록", action: testLoginAgency, Icon: Building2 },
  { label: "최고관리자", hint: "캠페인 등록, 선발, 검수와 정산", action: testLoginAdmin, Icon: ShieldCheck },
];

export default async function LoginPage() {
  const showTestLogin = process.env.NODE_ENV === "development" && isLocalPreview(await headers());
  return (
    <AccountPage title="로그인">
        <LoginForm />
        <div className="sc-auth-links">
          <Link href="/forgot-password">비밀번호 찾기</Link>
          <Link href="/contact">문의하기</Link>
          <Link href="/signup">회원가입</Link>
        </div>
        {showTestLogin && (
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
