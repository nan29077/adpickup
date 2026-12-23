import type { Metadata } from "next";
import { headers } from "next/headers";

export const SITE_NAME = "애드픽업";
export const SLOGAN = "나의 콘텐츠가 수익이 되는 순간";
const description = "블로그와 Instagram 배포부터 숏폼 제작까지, 내 채널과 잘 맞는 브랜드를 애드픽업에서 만나보세요.";

async function getSiteUrl(): Promise<URL> {
  // 공유 주소는 설정된 공개 원점만 사용한다. Docker 기본 localhost보다 실제 배포 주소가 우선이다.
  for (const value of [process.env.NEXT_PUBLIC_SITE_URL, process.env.NEXT_PUBLIC_APP_URL]) {
    if (!value || !URL.canParse(value)) continue;
    const site = new URL(value);
    if (!["https:", "http:"].includes(site.protocol)) continue;
    if (process.env.NODE_ENV === "production" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(site.hostname)) continue;
    return new URL(site.origin);
  }
  if (process.env.NODE_ENV === "production") return new URL("http://localhost:3071");
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") || requestHeaders.get("host") || "localhost:3071";
  const protocol = requestHeaders.get("x-forwarded-proto") || (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https");
  return new URL(`${protocol}://${host}`);
}

/** URL에 주문 번호, 추천 코드 등 요청별 정보를 넣지 않는다. */
export async function publicMetadata(path = "/", title?: string, summary = description): Promise<Metadata> {
  const metadataBase = await getSiteUrl();
  const shareTitle = title ? `${title} · ${SITE_NAME}` : `${SITE_NAME} | ${SLOGAN}`;
  const images = [{
    url: new URL("/og.png?v=adpickup-1", metadataBase).href,
    width: 1200, height: 630, type: "image/png",
    alt: `${SITE_NAME} · ${SLOGAN}`,
  }];
  return {
    metadataBase,
    title: title ?? { default: `${SITE_NAME} AdPickup | ${SLOGAN}`, template: `%s · ${SITE_NAME}` },
    description: summary,
    alternates: { canonical: path },
    openGraph: {
      type: "website", siteName: SITE_NAME, title: shareTitle, locale: "ko_KR",
      url: new URL(path, metadataBase).href, description: summary, images,
    },
    twitter: { card: "summary_large_image", title: shareTitle, description: summary, images },
  };
}
