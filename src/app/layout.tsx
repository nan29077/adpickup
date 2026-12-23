import type { Metadata, Viewport } from "next";
import { publicMetadata, SITE_NAME } from "@/lib/share-metadata";
import "./globals.css";
import "@/components/marketing/notification-bell.css";
import { KeepFormValues } from "@/components/keep-form-values";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return {
    ...await publicMetadata(),
    applicationName: SITE_NAME,
    keywords: [SITE_NAME, "AdPickup", "블로그 배포", "Instagram 배포", "AI 영상", "숏폼 배포", "쇼츠 커머스", "크리에이터"],
    formatDetection: { telephone: false },
    icons: {
      icon: [
        { url: "/favicon.ico?v=adpickup", sizes: "16x16 32x32 48x48 64x64 128x128 256x256" },
        { url: "/icon.png?v=adpickup", type: "image/png", sizes: "512x512" },
        { url: "/favicon.svg?v=adpickup", type: "image/svg+xml", sizes: "any" },
      ],
      apple: [{ url: "/apple-touch-icon.png?v=adpickup", type: "image/png", sizes: "180x180" }],
      shortcut: "/favicon.svg?v=adpickup",
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#6941f5",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="min-h-screen antialiased"><KeepFormValues />{children}</body>
    </html>
  );
}
