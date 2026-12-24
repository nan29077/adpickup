import type { Role, AdvertiserType } from "./schema";

export interface NavItem {
  href: string;
  label: string;
  icon: string;
  group?: string;
}

export function navForRole(role: Role, _advertiserType?: AdvertiserType | null, opts: { aiShorts?: boolean; upgrade?: boolean } = {}): NavItem[] {
  switch (role) {
    case "admin":
      return [
        { href: "/admin", label: "대시보드", icon: "IconDashboard", group: "홈" },
        { href: "/admin/campaigns", label: "캠페인 관리", icon: "IconMegaphone", group: "서비스 운영" },
        { href: "/admin/campaigns/new", label: "캠페인 등록", icon: "IconPlus" },
        { href: "/admin/members", label: "회원 관리", icon: "IconUsers" },
        { href: "/admin/requests", label: "영상 제작 의뢰", icon: "IconFilm" },
        { href: "/admin/inquiries", label: "고객 문의", icon: "IconMessageSquare" },
        { href: "/admin/notifications", label: "알림 센터", icon: "IconBell" },
        { href: "/admin/payments", label: "결제 관리", icon: "IconCreditCard", group: "결제 및 정산" },
        { href: "/admin/points", label: "대행사 포인트", icon: "IconGem" },
        { href: "/admin/payouts", label: "출금 신청", icon: "IconWallet" },

        { href: "/admin/referrals", label: "추천 수당", icon: "IconUsers" },
        { href: "/admin/settings", label: "정책 및 단가", icon: "IconSettings", group: "환경 설정" },
        { href: "/admin/launch", label: "오픈 준비", icon: "IconCheckCircle" },
        { href: "/admin/site", label: "사이트 관리", icon: "IconGlobe" },
        { href: "/admin/categories", label: "영상 카테고리", icon: "IconTag" },
        { href: "/admin/logs", label: "감사 로그", icon: "IconFileText" },
        { href: "/admin/ai-shorts", label: "AI 숏츠 설정", icon: "IconZap", group: "AI 스튜디오" },
        { href: "/admin/ai-shorts/providers", label: "공급사 및 모델", icon: "IconSettings" },
        { href: "/admin/ai-shorts/jobs", label: "작업 모니터", icon: "IconClipboardList" },
        { href: "/admin/ai-shorts/credit", label: "크레딧 관리", icon: "IconStar" },
        { href: "/admin/products", label: "상품 관리", icon: "IconPackage", group: "쇼츠 커머스" },
        { href: "/admin/products/orders", label: "판매 및 발주", icon: "IconReceipt" },
        { href: "/admin/products/categories", label: "상품 카테고리", icon: "IconTag" },
        { href: "/admin/products/cafe24", label: "카페24 연동", icon: "IconGlobe" },
      ];
    case "creator":
      return [
        { href: "/creator", label: "대시보드", icon: "IconDashboard" },
        // AI 숏츠: 최고관리자 스위치가 켜져 있을 때(또는 이전에 만든 숏츠가 있을 때)만 노출
        ...(opts.aiShorts
          ? [
              { href: "/creator/ai-shorts", label: "AI 숏츠 만들기", icon: "IconZap", group: "콘텐츠" },
            ]
          : []),
        { href: "/creator/campaigns", label: "캠페인", icon: "IconMegaphone", group: "수익" },
        { href: "/creator/requests", label: "영상 제작 의뢰", icon: "IconClipboard" },
        { href: "/creator/shorts-commerce", label: "쇼츠 커머스", icon: "IconShoppingBag" },
        { href: "/creator/points", label: "캠페인 수익 내역", icon: "IconGem" },
        { href: "/creator/wallet", label: "수익 / 출금", icon: "IconWallet" },
        { href: "/creator/community", label: "크리에이터 채널", icon: "IconGlobe", group: "커뮤니티" },
        { href: "/creator/notifications", label: "알림", icon: "IconBell", group: "계정" },
        { href: "/creator/social", label: "내 SNS 계정", icon: "IconLink" },
        // 충전이 일시 중단돼도 이미 발급한 계좌와 결제 내역은 확인할 수 있다.
        { href: "/creator/credit", label: "크레딧 충전·내역", icon: "IconStar" },
        { href: "/creator/referrals", label: "내 멘티 현황", icon: "IconUsers" },
        { href: "/creator/settings", label: "설정", icon: "IconSettings" },
        // 가입비를 결제하지 않은 일반회원에게만 노출
        ...(opts.upgrade
          ? [{ href: "/creator/upgrade", label: "프로 업그레이드 결제", icon: "IconCreditCard", group: "결제" }]
          : []),
      ];
    case "advertiser":
      return [
        { href: "/agency", label: "대시보드", icon: "IconDashboard" },
        { href: "/agency/campaigns", label: "내 광고", icon: "IconMegaphone", group: "광고" },
        { href: "/agency/campaigns/new", label: "광고 등록", icon: "IconPlus" },
        { href: "/agency/points", label: "포인트 충전·내역", icon: "IconGem", group: "결제" },
        { href: "/agency/notifications", label: "알림", icon: "IconBell", group: "계정" },
        { href: "/agency/settings", label: "설정", icon: "IconSettings" },
      ];
  }
}
