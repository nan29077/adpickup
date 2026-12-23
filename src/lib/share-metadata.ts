import type { Metadata } from "next";
import { headers } from "next/headers";
import { quickTunnelOrigin } from "./preview-host";

export const SITE_NAME = "애드픽업";
export const SLOGAN = "나의 콘텐츠가 수익이 되는 순간";
const description = "블로그와 Instagram 배포부터 숏폼 제작까지, 내 채널과 잘 맞는 브랜드를 애드픽업에서 만나보세요.";

async function getSiteUrl(): Promise<URL> {
  // 개발용 터널 주소는 실행할 때마다 달라진다. 운영 주소는 환경 설정만 신뢰한다.
  if (process.env.NODE_ENV === "development") {
    const tunnel = quickTunnelOrigin(await headers());
    if (tunnel) return new URL(tunnel);
  }
  for (const value of [process.env.NEXT_PUBLIC_SITE_URL, process.env.NEXT_PUBLIC_APP_URL]) {
    if (!value || !URL.canParse(value)) continue;
    const site = new URL(value);
    if (!["https:", "http:"].includes(site.protocol)) continue;
    if (process.env.NODE_ENV === "production" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(site.hostname)) continue;
    return new URL(site.origin);
  }
  return new URL("http://localhost:3071");
}

/** URL에 주문 번호, 추천 코드 등 요청별 정보를 넣지 않는다. */
export async function publicMetadata(path = "/", title?: string, summary = description): Promise<Metadata> {
  const metadataBase = await getSiteUrl();
  const shareTitle = title ? `${title} · ${SITE_NAME}` : `${SITE_NAME} | ${SLOGAN}`;
  const images = [{
    url: new URL("/og.png?v=adpickup-2", metadataBase).href,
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
