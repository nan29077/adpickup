import Link from "next/link";
import { SiteHeader } from "@/components/marketing/site-header";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { LEGAL_TITLES, businessInfo, legalDocument, legalEffectiveDate, type LegalKind } from "@/lib/legal";
import { LegalFooter } from "./legal-footer";
import "@/app/sellerclip.css";

/** 약관·개인정보처리방침·환불정책 공개 페이지 */
export async function LegalPage({ kind }: { kind: LegalKind }) {
  const user = await getCurrentUser();
  const db = getDb();
  const { settings } = db;
  const body = legalDocument(settings, kind);
  const effective = legalEffectiveDate(settings);
  return (
    <div className="sellerclip">
      <SiteHeader user={user} db={db} />
      <main className="wrap legal-page">
        <nav className="guide-links" aria-label="정책 선택">
          {Object.entries(LEGAL_TITLES).map(([key, label]) => (
            <Link key={key} href={`/${key}`} aria-current={key === kind ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
        <header>
          <h1>{LEGAL_TITLES[kind]}</h1>
          <p>운영 회사 {businessInfo(settings).company_name}</p>
          <p>시행일 <time dateTime={effective}>{effective}</time></p>
        </header>
        <article>
          {settings.legal_docs?.[kind]?.trim() ? body : body.split("\n\n").map((block, index) => {
            const [heading, ...lines] = block.split("\n");
            if (!lines.length) return <p key={index}>{block}</p>;
            return <section key={index}><h2>{heading}</h2><p>{lines.join("\n")}</p></section>;
          })}
        </article>
      </main>
      <footer className="clip-footer"><div className="wrap"><LegalFooter tone="light" /></div></footer>
    </div>
  );
}
