import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui";
import { LegalFooter } from "@/components/site/legal-footer";
import { GuestInquiryForm } from "@/components/support/guest-inquiry-form";
import { getCurrentUser } from "@/lib/auth";
import { roleHome } from "@/lib/routes";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "문의하기" };

export default async function ContactPage() {
  const user = await getCurrentUser();
  return (
    <main className="mx-auto min-h-screen max-w-xl px-5 py-10">
      <Link href="/" aria-label="셀러클립 홈" className="sc-site-logo mb-7 inline-block text-[28px]">SellerClip</Link>
      <h1 className="text-2xl font-extrabold text-gray-900">문의하기</h1>
      <p className="mt-1 break-keep text-sm leading-6 text-gray-600">
        {user
          ? <>로그인한 회원은 <Link href={roleHome(user.role)} className="font-semibold text-brand-purple underline">대시보드</Link>의 문의하기 버튼에서 대화 내역을 보며 상담할 수 있습니다.</>
          : "로그인하지 않아도 문의할 수 있습니다. 답변은 이메일로 보내 드립니다."}
      </p>
      <Card className="mt-6"><GuestInquiryForm /></Card>
      <LegalFooter tone="light" className="mt-10 border-t border-gray-200 pt-6" />
    </main>
  );
}
