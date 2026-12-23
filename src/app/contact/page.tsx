import Link from "next/link";
import { SiteHeader } from "@/components/marketing/site-header";
import { LegalFooter } from "@/components/site/legal-footer";
import { GuestInquiryForm } from "@/components/support/guest-inquiry-form";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { roleHome } from "@/lib/routes";
import { publicMetadata } from "@/lib/share-metadata";
import "@/app/sellerclip.css";

export const dynamic = "force-dynamic";
export function generateMetadata() {
  return publicMetadata("/contact", "문의하기", "애드픽업 이용 중 궁금한 점을 남겨 주세요. 로그인 없이 문의하고 이메일로 답변을 받을 수 있어요.");
}

export default async function ContactPage() {
  const user = await getCurrentUser();
  return (
    <div className="sellerclip">
      <SiteHeader user={user} db={getDb()} />
      <main className="wrap legal-page pt-6 sm:pt-10">
        <header>
          <h1>문의하기</h1>
          <p className="leading-6">
            {user
              ? <>로그인한 회원은 <Link href={roleHome(user.role)} className="font-semibold text-brand-purple underline">대시보드</Link>의 문의하기에서 대화 내역을 보며 상담할 수 있어요.</>
              : "로그인하지 않아도 문의할 수 있어요. 답변은 이메일로 보내 드립니다."}
          </p>
        </header>
        <div className="mt-6 sm:mt-8 sm:px-4"><GuestInquiryForm /></div>
      </main>
      <footer className="clip-footer"><div className="wrap"><LegalFooter tone="light" /></div></footer>
    </div>
  );
}
