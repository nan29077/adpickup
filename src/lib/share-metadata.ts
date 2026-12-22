import { headers } from "next/headers";

const SITE_SHARE_IMAGE = {
  url: "/og.png",
  width: 1200,
  height: 630,
  type: "image/png",
  alt: "셀러클립 | 브랜드와 크리에이터를 잇는 숏폼 캠페인 플랫폼",
};

export async function getSiteUrl(): Promise<URL> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (configured) {
    try { return new URL(configured); } catch { /* use the environment fallback */ }
  }
  // 운영에서는 요청 헤더 대신 설정된 대표 주소를 사용한다.
  if (process.env.NODE_ENV === "production") return new URL("http://localhost:3071");
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") || requestHeaders.get("host") || "localhost:3071";
  const protocol = requestHeaders.get("x-forwarded-proto") || (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https");
  return new URL(`${protocol}://${host}`);
}

export function getSiteShareImage(siteUrl: URL) {
  // Next.js 개발 모드는 상대 소셜 이미지 주소를 localhost 기준으로 해석한다.
  return { ...SITE_SHARE_IMAGE, url: new URL(SITE_SHARE_IMAGE.url, siteUrl).href };
}
