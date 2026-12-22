import type { Metadata, Viewport } from "next";
import { getSiteShareImage, getSiteUrl } from "@/lib/share-metadata";
import "./globals.css";
import { KeepFormValues } from "@/components/keep-form-values";

export const dynamic = "force-dynamic";

const SITE_NAME = "셀러클립";
const SITE_TITLE = "셀러클립 SellerClip | 크리에이터 캠페인 플랫폼";
const SITE_DESCRIPTION =
  "일거리와 크리에이터가 만나는 캠페인 플랫폼. 블로그와 Instagram 배포부터 숏폼 제작, 쇼츠 커머스까지 셀러클립에서 시작하세요.";
const SHARE_TITLE = `일거리와 크리에이터를 잇는 숏폼 캠페인 | ${SITE_NAME}`;
const SHARE_DESCRIPTION = "AI로 영상을 만들고, 숏폼 캠페인과 쇼츠 커머스에 참여해 보세요.";

export async function generateMetadata(): Promise<Metadata> {
  const metadataBase = await getSiteUrl();
  const shareImage = getSiteShareImage(metadataBase);
  return {
    metadataBase,
    title: {
      default: SITE_TITLE,
      template: `%s · ${SITE_NAME}`,
    },
    description: SITE_DESCRIPTION,
    applicationName: SITE_NAME,
    keywords: ["셀러클립", "블로그 배포", "Instagram 배포", "AI 영상", "숏폼 배포", "쇼츠 커머스", "크리에이터", "SellerClip"],
    formatDetection: { telephone: false },
    icons: {
      icon: [
        { url: "/favicon.svg", type: "image/svg+xml", sizes: "any" },
      ],
      apple: [{ url: "/apple-touch-icon.png", type: "image/png", sizes: "180x180" }],
      shortcut: "/favicon.svg",
    },
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title: SHARE_TITLE,
      description: SHARE_DESCRIPTION,
      locale: "ko_KR",
      url: "/",
      images: [shareImage],
    },
    twitter: {
      card: "summary_large_image",
      title: SHARE_TITLE,
      description: SHARE_DESCRIPTION,
      images: [shareImage],
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#6743ff",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body className="min-h-screen antialiased"><KeepFormValues />{children}</body>
    </html>
  );
}
