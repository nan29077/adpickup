import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { IconDownload } from "@/components/icons";
import { getDb } from "@/lib/db";
import { businessInfo, businessInfoLines } from "@/lib/legal";

function ServiceLinks() {
  return (
    <div className="footer-main">
      <Link className="sc-site-logo" href="/" aria-label="애드픽업 홈"><BrandLogo /></Link>
      <nav aria-label="서비스 안내">
        <a href="/adpickup-guide-creator.pdf" download>크리에이터 가이드</a>
        <Link href="/revenue/referral">멘토와 멘티</Link>
        <Link href="/signup?type=agency">대행사 가입</Link>
      </nav>
      <a className="clip-button primary service-download" href="/adpickup-service.pdf" download="애드픽업_서비스_소개서.pdf">
        <IconDownload size={18} />
        서비스 소개서 다운로드
        <span>PDF</span>
      </a>
    </div>
  );
}

/** 공개 페이지의 서비스 안내와 공통 약관·사업자 정보 */
export function LegalFooter({ tone = "dark", className = "" }: { tone?: "dark" | "light"; className?: string }) {
  const info = businessInfo(getDb().settings);
  const lines = businessInfoLines(info);
  const muted = tone === "dark" ? "text-gray-300" : "text-[var(--muted)]";
  const strong = tone === "dark" ? "text-white" : "text-[var(--ink)]";
  return (
    <div className={`text-[13px] leading-5 ${muted} ${className}`}>
      {tone === "light" && <ServiceLinks />}
      <nav aria-label="약관 및 정책" className="flex flex-wrap gap-x-4 [&>a]:flex [&>a]:min-h-10 [&>a]:items-center">
        <Link href="/terms" className={`font-semibold ${strong}`}>이용약관</Link>
        <Link href="/privacy" className={`font-bold ${strong}`}>개인정보처리방침</Link>
        <Link href="/refund" className={`font-semibold ${strong}`}>환불정책</Link>
        <Link href="/contact" className={`font-semibold ${strong}`}>문의하기</Link>
      </nav>
      <div className="mt-2 break-keep [overflow-wrap:anywhere]">
        <strong className={`font-bold ${strong}`}>애드픽업</strong>
        <dl className="mt-1 flex flex-col gap-x-5 gap-y-1 sm:flex-row sm:flex-wrap">
          {lines.map((l) => (
            <div key={l.label} className="flex gap-1.5">
              <dt className="shrink-0">{l.label} :</dt>
              <dd>{l.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p>© {info.company_name}. All rights reserved.</p>
    </div>
  );
}
