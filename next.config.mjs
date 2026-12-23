/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  // Quick Tunnel로 접속한 브라우저의 개발 리소스와 HMR 요청을 허용한다.
  allowedDevOrigins: ["*.trycloudflare.com"],
  // 카카오톡 등 스크립트를 실행하지 않는 공유 미리보기에도 메타 태그를 head에서 제공한다.
  htmlLimitedBots: /.*/,
  outputFileTracingExcludes: { "/*": ["./.local-archive/**", "./.work/**", "./sellerclip-data/**", "./.env*"] },
  // next dev 가 저장소의 AGENTS.md 를 자동으로 고쳐 쓰지 않게 한다
  agentRules: false,
  poweredByHeader: false,
  // Isolate this app's Next output from stale files held by a previous local preview.
  // Docker 빌드 시 SELLERCLIP_NEXT_DIST_DIR=.next
  distDir: process.env.SELLERCLIP_NEXT_DIST_DIR || (process.env.NODE_ENV === "production" ? ".next-sellerclip-build" : ".next-sellerclip"),
  // AWS 배포 시 standalone 출력 모드 사용 (Docker 이미지 최적화)
  // 로컬 개발 시 standalone 출력은 비활성화 (번들 크기 축소 목적)
  output: process.env.SELLERCLIP_NEXT_DIST_DIR ? "standalone" : undefined,

  compiler: {
    removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error", "warn"] } : false,
  },

  images: {
    // 보안: 외부 임의 주소 이미지 최적화(열린 프록시) 차단. next/image 는 사이트 내부 이미지(/images/...)만 사용한다.
    // AVIF 인코딩 경로의 알려진 취약점을 피하기 위해 webp 만 사용한다.
    formats: ["image/webp"],
    minimumCacheTTL: 60,
    remotePatterns: [],
  },

  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
    // 개발 서버 Turbopack 디스크 캐시를 끈다 — 서버를 끈 채 코드를 고친 뒤 다시 켜면
    // 오래된 캐시 때문에 페이지가 무한 새로고침되던 문제 방지 (예전 webpack 설정의 config.cache = false 와 같은 목적)
    turbopackFileSystemCacheForDev: false,
  },
  // AI 숏츠 작업 엔진(백그라운드 처리)은 src/instrumentation.ts 에서 서버 시작 시 함께 띄운다 (Next 15+ 기본 지원)
  // ffmpeg 실행 파일 경로를 런타임에 찾으므로 번들에서 제외한다
  serverExternalPackages: ["ffmpeg-static"],

  // 없어진 구매자(/buyer) 화면의 옛 주소는 홈으로 보낸다 (예전에는 빈 페이지 5개가 각각 redirect 했다)
  async redirects() {
    return [
      { source: "/sellerclip-guide-creator.pdf", destination: "/adpickup-guide-creator.pdf", permanent: true },
      { source: "/images/brand/sellerclip-logo.svg", destination: "/images/brand/adpickup-logo.svg", permanent: true },
      { source: "/images/brand/sellerclip-mark.svg", destination: "/images/brand/adpickup-mark.svg", permanent: true },
      { source: "/buyer", destination: "/", permanent: true },
      { source: "/buyer/:path*", destination: "/", permanent: true },
    ];
  },

  async headers() {
    return [
      {
        source: "/adpickup-service.pdf",
        headers: [{
          key: "Content-Disposition",
          value: `attachment; filename="adpickup-service.pdf"; filename*=UTF-8''${encodeURIComponent("애드픽업_서비스_소개서.pdf")}`,
        }],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // 브라우저가 항상 https 로 접속하도록 (http 로컬 개발에서는 브라우저가 무시함)
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // 콘텐츠 보안 정책(최소 범위): 플러그인 객체·base 태그 변조·외부 사이트 프레임 삽입·외부로의 폼 전송 차단.
          // 스크립트/이미지 출처는 Next.js 인라인 스크립트와 외부 썸네일 때문에 제한하지 않는다.
          { key: "Content-Security-Policy", value: "object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
