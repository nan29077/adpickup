import Link from "next/link";
import { getDb } from "@/lib/db";
import { businessInfo, businessInfoLines } from "@/lib/legal";

/** 사이트 공통 푸터 하단: 약관 링크 + 사업자 정보 (입력된 항목만 표시) */
export function LegalFooter({ tone = "dark", className = "" }: { tone?: "dark" | "light"; className?: string }) {
  const info = businessInfo(getDb().settings);
  const lines = businessInfoLines(info).filter((l) => l.label !== "개인정보 보호책임자");
  const muted = tone === "dark" ? "text-gray-300" : "text-[var(--muted)]";
  const strong = tone === "dark" ? "text-white" : "text-[var(--ink)]";
  return (
    <div className={`text-[13px] leading-5 ${muted} ${className}`}>
      <nav aria-label="약관 및 정책" className="flex flex-wrap gap-x-4 [&>a]:flex [&>a]:min-h-10 [&>a]:items-center">
        <Link href="/terms" className={`font-semibold ${strong}`}>이용약관</Link>
        <Link href="/privacy" className={`font-bold ${strong}`}>개인정보처리방침</Link>
        <Link href="/refund" className={`font-semibold ${strong}`}>환불정책</Link>
        <Link href="/contact" className={`font-semibold ${strong}`}>문의하기</Link>
      </nav>
      {lines.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 break-keep [overflow-wrap:anywhere]">
          {lines.map((l) => (
            <span key={l.label}>
              {l.label} {l.value}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
