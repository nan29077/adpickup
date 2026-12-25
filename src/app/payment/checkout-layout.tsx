import type { ReactNode } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { MemberShell } from "@/components/layout/member-shell";
import { PaymentGuide } from "@/components/payment-choice";
import { PageHeader } from "@/components/ui";
import type { Profile } from "@/lib/schema";

/** 주문 화면. 이용 중인 회원에게는 평소 쓰는 메뉴를 함께 보여 준다. */
export function CheckoutLayout({ user, title, description, activeHref, children, orderOnly = false }: {
  orderOnly?: boolean;
  user: Profile;
  title: string;
  description: string;
  activeHref: string;
  children: ReactNode;
}) {
  const page = (
    <div className="pay-page">
      <PageHeader title={title} description={description} action={<PaymentGuide orderOnly={orderOnly} />} />
      {children}
    </div>
  );
  if (user.status === "active" && user.role !== "admin") {
    return <MemberShell user={user} activeHref={activeHref}>{page}</MemberShell>;
  }
  return (
    <main className="mx-auto w-full max-w-[1240px] px-4 pb-12 sm:px-6">
      <header className="mb-6 border-b border-[var(--line)] py-4 sm:mb-8">
        <Link href="/" aria-label="애드픽업 홈" className="sc-site-logo text-[21px] sm:text-2xl"><BrandLogo /></Link>
      </header>
      {page}
    </main>
  );
}
