// 관리자 "사이트 관리"에서 설정한 배너·이용 방법 블록을 실제 화면에 표시하는 컴포넌트 (서버 컴포넌트)
import Link from "next/link";
import type { SiteBanner, SiteHowtoBlock } from "@/lib/schema";
import { isHttpUrl, isInternalPath } from "@/lib/url";

const DEFAULT_GRADIENT = "linear-gradient(115deg, #4022a8, #6941f5)";
// 관리자 화면에서 고르는 값은 "linear-gradient(...)" 형태. 그 외(과거 tailwind 클래스 문자열 등)는 기본값으로 대체
const SAFE_GRADIENT = /^linear-gradient\([#%,.\s\w()-]+\)$/;

function bannerHref(href: string): string | null {
  const v = (href ?? "").trim();
  if (!v) return null;
  if (v === "/register") return "/signup"; // 과거 기본 배너의 존재하지 않는 경로 보정
  if (isInternalPath(v) || isHttpUrl(v)) return v;
  return null;
}

export function SiteBanners({ banners }: { banners: SiteBanner[] | undefined }) {
  const active = (banners ?? []).filter((b) => b.is_active && b.title?.trim());
  if (active.length === 0) return null;
  return (
    <section aria-label="안내 배너" className="wrap space-y-3 py-6">
      {active.map((b, index) => {
        const href = bannerHref(b.cta_href);
        const external = href ? isHttpUrl(href) : false;
        const background = SAFE_GRADIENT.test(b.gradient ?? "") ? b.gradient : DEFAULT_GRADIENT;
        // 첫 번째(맨 위) 배너는 메인 배너 레이아웃 — 예전처럼 id("banner-1")에 묶여 있으면 그 배너를 지우고 새로 만들 때 적용되지 않았다
        const isMainBanner = index === 0;
        return (
          <div key={b.id} className={`flex flex-col gap-4 rounded-2xl p-5 text-white sm:px-7 ${isMainBanner ? "lg:flex-row lg:items-center" : "sm:flex-row sm:items-center sm:justify-between"}`} style={{ background }}>
            <div className={isMainBanner ? "sc-main-banner-copy min-w-0 lg:flex-1" : "min-w-0"}>
              <p className="text-lg font-black leading-snug">{b.title}</p>
              {b.subtitle && <p className="mt-1 text-sm text-white/85">{b.subtitle}</p>}
            </div>
            {href && b.cta_label && (
              external ? (
                <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-white px-5 text-center text-sm font-bold text-gray-900">
                  {b.cta_label}
                </a>
              ) : (
                <Link href={href} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-white px-5 text-center text-sm font-bold text-gray-900">
                  {b.cta_label}
                </Link>
              )
            )}
          </div>
        );
      })}
    </section>
  );
}

export function SiteHowto({ blocks, role }: { blocks: SiteHowtoBlock[] | undefined; role: "creator" | "advertiser" }) {
  const list = (blocks ?? [])
    .filter((b) => (b.role === role || b.role === "all") && b.title?.trim())
    .sort((a, b) => (a.step ?? 0) - (b.step ?? 0));
  if (list.length === 0) return null;
  return (
    <section aria-label="이용 방법" className="rounded-2xl border border-[var(--line)] bg-white p-4 sm:p-6">
      <h2 className="text-lg font-bold">이용 방법</h2>
      <ol className="mt-4 grid gap-3 lg:grid-cols-3">
        {list.map((b, i) => (
          <li key={`${b.step}-${i}`} className="flex gap-3 rounded-xl bg-[var(--canvas)] p-3 sm:p-4">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--tint)] text-sm font-bold text-[var(--primary)]">{i + 1}</span>
            <div className="min-w-0">
              <p className="text-[15px] font-bold">{b.title}</p>
              {b.description && <p className="mt-1 text-sm leading-5 text-[var(--muted)]">{b.description}</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
