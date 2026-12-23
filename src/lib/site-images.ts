const MARGIN_PRESETS = [
  { id: "margin-creator-studio", label: "크리에이터 스튜디오" },
  { id: "margin-product-shoot", label: "제품 촬영 작업실" },
  { id: "margin-editing-room", label: "영상 편집실" },
  { id: "margin-daylight-loft", label: "햇살 드는 스튜디오" },
  { id: "margin-team-production", label: "숏폼 제작팀" },
];

const BANNER_PRESETS = [
  { id: "banner-first-shoot", label: "제품 촬영 현장" },
  { id: "banner-edit-and-publish", label: "편집하는 크리에이터" },
  { id: "banner-commerce", label: "헤드폰 상품 사진" },
  { id: "banner-creative-team", label: "멘토와 멘티" },
  { id: "banner-mobile-studio", label: "러닝화 착용 컷" },
];

export const MARGIN_IMAGE_SLOTS = [
  { id: "home-margin", label: "홈 이용 가이드", original: "/images/site-presets/banner-first-shoot.jpg" },
] as const;

export const BANNER_IMAGE_SLOTS = [
  { id: "home-banner-1", label: "중앙 · 크리에이터", original: "/images/clips/creator.webp" },
  { id: "home-banner-2", label: "왼쪽 · 오렌지 주스", original: "/images/clips/citrus.webp" },
  { id: "home-banner-3", label: "오른쪽 · 패션", original: "/images/clips/street.webp" },
] as const;

export type SiteImageSlot = (typeof MARGIN_IMAGE_SLOTS | typeof BANNER_IMAGE_SLOTS)[number];
export type SiteImageSelections = Partial<Record<SiteImageSlot["id"], string>>;

export function getSiteImageOptions(slot: SiteImageSlot) {
  const isMargin = slot.id.endsWith("-margin");
  const presets = isMargin ? MARGIN_PRESETS : BANNER_PRESETS;
  return [
    { id: "default", label: isMargin ? "기본 이미지" : "기존 이미지", src: slot.original },
    ...presets.map((preset) => ({ ...preset, src: `/images/site-presets/${preset.id}.jpg` })),
  ];
}

export function getSiteImage(slot: SiteImageSlot, selections?: SiteImageSelections) {
  const options = getSiteImageOptions(slot);
  return options.find((option) => option.id === selections?.[slot.id]) ?? options[0];
}

/** 메인 배너 배경색 */
export const BANNER_GRADIENTS = [
  { label: "퍼플→핑크 (기본)", value: "linear-gradient(135deg, #7c3aed 0%, #ec4899 100%)" },
  { label: "옐로우→레드",      value: "linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)" },
  { label: "블루→사이언",      value: "linear-gradient(135deg, #3b82f6 0%, #06b6d4 100%)" },
  { label: "그린→에메랄드",    value: "linear-gradient(135deg, #10b981 0%, #34d399 100%)" },
  { label: "다크",             value: "linear-gradient(135deg, #1f2937 0%, #374151 100%)" },
];
