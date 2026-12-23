import type { ReactNode } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { Card, PageHeader } from "@/components/ui";
import { PaymentHeading } from "@/components/payment-choice";

interface CheckoutLayoutProps {
  title: string;
  ready: boolean;
  summary: ReactNode;
  children: ReactNode;
}

export function CheckoutLayout({ title, ready, summary, children }: CheckoutLayoutProps) {
  return (
    <main className="mx-auto w-full max-w-[1040px] px-4 pb-12 sm:px-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-x-4 border-b border-[var(--line)] py-4 sm:mb-8">
        <Link href="/" aria-label="애드픽업 홈" className="sc-site-logo text-[21px] sm:text-2xl"><BrandLogo /></Link>
        <nav aria-label="결제 정책" className="flex items-center gap-4 text-[13px] font-medium text-[var(--muted)]">
          <Link href="/terms" target="_blank" className="py-3 hover:text-brand-purple">이용약관</Link>
          <Link href="/refund" target="_blank" className="py-3 hover:text-brand-purple">환불정책</Link>
        </nav>
      </header>
      <PageHeader title={title} />
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 lg:gap-5">
        <Card>
          <PaymentHeading title="결제 수단" ready={ready} />
          <div className="mt-4 space-y-3">{children}</div>
        </Card>
        <Card>{summary}</Card>
      </div>
      <nav aria-label="서비스 안내" className="mt-5 flex flex-wrap justify-center gap-x-5 text-[13px] text-[var(--muted)]">
        <Link href="/privacy" className="py-3 hover:text-brand-purple">개인정보처리방침</Link>
        <Link href="/contact" className="py-3 hover:text-brand-purple">문의하기</Link>
      </nav>
    </main>
  );
}
