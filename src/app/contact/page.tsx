import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SiteHeader } from "@/components/marketing/site-header";
import { LegalFooter } from "@/components/site/legal-footer";
import { GuestInquiryForm } from "@/components/support/guest-inquiry-form";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { roleHome } from "@/lib/routes";
import { publicMetadata } from "@/lib/share-metadata";
import "@/app/sellerclip.css";
import "./contact.css";

export const dynamic = "force-dynamic";
export function generateMetadata() {
  return publicMetadata("/contact", "문의하기", "애드픽업 이용 중 궁금한 점을 남겨 주세요. 로그인 없이 문의하고 이메일로 답변을 받을 수 있어요.");
}

export default async function ContactPage() {
  const user = await getCurrentUser();
  return (
    <div className="sellerclip">
      <SiteHeader user={user} db={getDb()} />
      <main className="wrap contact-page">
        <header className="contact-banner">
          <div>
            <p className="kicker">애드픽업 고객센터</p>
            <h1>문의하기</h1>
          </div>
          <p className="contact-intro">
            {user
              ? <>이전 상담은 <Link href={roleHome(user.role)}>대시보드</Link>의 ‘문의하기’에서 이어갈 수 있어요. 아래 양식으로 남긴 문의에는 이메일로 답변드려요.</>
              : <>로그인 없이 언제든 문의를 남겨 주세요.<br />답변은 입력하신 이메일로 보내 드려요.</>}
          </p>
          <div className="contact-photo">
            <Image src="/images/site-presets/talk.webp" alt="" fill unoptimized priority />
          </div>
        </header>
        <div className="contact-body">
          <div><GuestInquiryForm /></div>
          <aside className="contact-tips">
            <h2>문의 전에 확인해 주세요</h2>
            <p>가입이나 결제 중 문제가 생겼다면 화면에 나온 안내 문구와 발생 시각을 적어 주세요. 캠페인 문의라면 캠페인 이름과 진행 단계를 알려 주세요.</p>
            <p>비밀번호, 인증번호, 상품권 번호는 적지 마세요.</p>
            <nav aria-label="도움말">
              {[
                ["/forgot-password", "비밀번호 찾기"],
                ["/#membership", "가입·결제 안내"],
                ["/#faq", "자주 묻는 질문"],
              ].map(([href, label]) => (
                <Link href={href} key={href} target="_blank" rel="noopener">
                  {label}<ArrowUpRight size={17} aria-hidden />
                  <span className="sr-only">새 창에서 열기</span>
                </Link>
              ))}
            </nav>
          </aside>
        </div>
      </main>
      <footer className="clip-footer"><div className="wrap"><LegalFooter tone="light" /></div></footer>
    </div>
  );
}
