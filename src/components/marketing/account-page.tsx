import { BrandLogo } from "@/components/brand-logo";
import Link from "next/link";
import type { ReactNode } from "react";
import "./account-page.css";

export function AccountPage({
  title,
  children,
  symbol,
  showPolicies = true,
}: {
  title: string;
  children: ReactNode;
  symbol?: ReactNode;
  showPolicies?: boolean;
}) {
  return (
    <main className="sc-auth-page">
      <Link href="/" aria-label="애드픽업 홈" className="sc-site-logo"><BrandLogo /></Link>
      <section className={symbol ? "sc-auth-card sc-auth-notice" : "sc-auth-card"}>
        {symbol && <div className="sc-auth-symbol" aria-hidden>{symbol}</div>}
        <h1>{title}</h1>
        {children}
      </section>
      {showPolicies && (
        <nav aria-label="약관 및 정책">
          <Link href="/terms">이용약관</Link>
          <Link href="/privacy">개인정보처리방침</Link>
          <Link href="/refund">환불정책</Link>
        </nav>
      )}
    </main>
  );
}
