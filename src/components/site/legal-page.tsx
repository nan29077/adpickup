import Link from "next/link";
import Image from "next/image";
import { getDb } from "@/lib/db";
import { LEGAL_TITLES, legalDocument, legalEffectiveDate, type LegalKind } from "@/lib/legal";
import { LegalFooter } from "./legal-footer";

/** 약관·개인정보처리방침·환불정책 공개 페이지 */
export function LegalPage({ kind }: { kind: LegalKind }) {
  const settings = getDb().settings;
  const body = legalDocument(settings, kind);
  const others = (Object.keys(LEGAL_TITLES) as LegalKind[]).filter((k) => k !== kind);
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-5 py-10">
      <Link href="/" className="sc-auth-brand mb-8 inline-flex items-center gap-2 text-xl font-black tracking-tight" aria-label="셀러클립 메인으로">
        <Image src="/images/brand/sellerclip-mark.svg" alt="" width={36} height={36} />
        <span>Seller</span><b>Clip</b>
      </Link>
      <h1 className="text-2xl font-extrabold text-gray-900">{LEGAL_TITLES[kind]}</h1>
      <p className="mt-1 text-sm text-gray-500">시행일 {legalEffectiveDate(settings)}</p>
      <article className="mt-6 whitespace-pre-line break-keep rounded-2xl border border-gray-200 bg-white p-6 text-sm leading-7 text-gray-800 shadow-sm">
        {body}
      </article>
      <div className="mt-6 flex flex-wrap gap-3 text-sm">
        {others.map((k) => (
          <Link key={k} href={`/${k}`} className="font-semibold text-brand-purple hover:underline">{LEGAL_TITLES[k]} 보기</Link>
        ))}
        <Link href="/" className="font-semibold text-gray-500 hover:underline">홈으로</Link>
      </div>
      <LegalFooter tone="light" className="mt-10 border-t border-gray-200 pt-6" />
    </main>
  );
}
