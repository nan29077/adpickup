import Link from "next/link";
import { headers } from "next/headers";
import { Suspense } from "react";
import { ArrowUpRight, Building2, Film, ShieldCheck, UserRound } from "lucide-react";
import { testLoginAdmin, testLoginAgency, testLoginCreator, testLoginStarter } from "@/lib/actions/auth-actions";
import { testLoginMode } from "@/lib/preview-host";
import { AccountPage } from "@/components/marketing/account-page";
import { CampaignInput, LoginForm, TestNotice } from "./login-form";

const accounts = [
  { label: "프로 크리에이터", hint: "캠페인 참여와 수익 관리", action: testLoginCreator, Icon: Film },
  { label: "일반 크리에이터", hint: "가입 직후와 프로 전환", action: testLoginStarter, Icon: UserRound },
  { label: "광고주(대행사)", hint: "포인트 충전과 광고 등록", action: testLoginAgency, Icon: Building2 },
  { label: "최고관리자", hint: "캠페인 등록, 선발, 검수와 정산", action: testLoginAdmin, Icon: ShieldCheck },
];

export default async function LoginPage() {
  const showTestLogin = testLoginMode(await headers()) !== null;
  return (
    <AccountPage title="로그인">
      {showTestLogin && (
        <section className="mt-3 border-b border-slate-100 pb-5" aria-labelledby="test-login-title">
          <h2 id="test-login-title" className="text-[15px] font-bold">계정별 테스트 로그인</h2>
          <Suspense><TestNotice /></Suspense>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {accounts.map(({ label, hint, action, Icon }) => (
              <form key={label} action={action}>
                <Suspense><CampaignInput /></Suspense>
                <button type="submit"
                  className="group h-full min-h-12 w-full rounded-xl border border-[#e6e1fc] bg-[#f9f8ff] px-2 py-3 text-left transition hover:border-violet-400 hover:bg-violet-50 min-[440px]:px-3">
                  <span className="flex items-center gap-1.5 text-[13px] font-bold tracking-tight text-slate-800 min-[440px]:text-sm">
                    <Icon size={16} className="shrink-0 text-brand-purple" />{label}
                    <ArrowUpRight size={14} className="ml-auto hidden shrink-0 text-slate-400 group-hover:text-brand-purple min-[440px]:block" />
                  </span>
                  <span className="mt-1 hidden text-xs text-slate-500 min-[440px]:block">{hint}</span>
                </button>
              </form>
            ))}
          </div>
        </section>
      )}
      <LoginForm />
      <div className="sc-auth-links">
        <Link href="/forgot-password">비밀번호 찾기</Link>
        <Link href="/contact">문의하기</Link>
        <Link href="/signup">회원가입</Link>
      </div>
    </AccountPage>
  );
}
