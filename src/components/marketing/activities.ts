import { BookOpen, CirclePlay, Instagram, Megaphone, ShoppingBag, Users } from "lucide-react";

export const activities = {
  blog: {
    Icon: BookOpen, title: "블로그 배포", image: "/images/site-presets/writer.webp",
    summary: "장소나 제품을 직접 경험한 뒤 사진과 글로 소개하고 공개한 글의 주소를 제출해요.",
    example: "카페 방문기", work: "blog",
  },
  instagram: {
    Icon: Instagram, title: "Instagram 배포", image: "/images/site-presets/makeup.webp",
    summary: "내 피드에 사진과 후기를 올리거나, 배정받은 영상을 릴스로 공유해요.",
    example: "립 제품 피드", work: "instagram",
  },
  "ai-video": {
    Icon: CirclePlay, title: "숏폼 영상 제작", image: "/images/site-presets/producer.webp",
    summary: "아이디어를 장면별로 구성하고 직접 촬영·편집한 영상을 제출해 검수받아요.",
    example: "15초 음료 영상", work: "video",
  },
  distribution: {
    Icon: Megaphone, title: "숏폼 배포", image: "/images/site-presets/runner.webp",
    summary: "준비된 숏폼을 내 채널에 게시하고 공개 링크를 제출해 배포를 인증해요.",
    example: "러닝화 쇼츠", work: "short",
  },
  "shorts-commerce": {
    Icon: ShoppingBag, title: "쇼츠 커머스", image: "/images/site-presets/listener.webp",
    summary: "내 YouTube 쇼츠에 상품을 연결하고 판매가 확정되면 수수료를 받아요.",
    example: "헤드폰 상품 연동", work: null,
  },
  referral: {
    Icon: Users, title: "친구 추천", image: "/images/site-presets/banner-creative-team.jpg",
    summary: "내 추천 링크로 친구를 초대하세요. 멘티의 가입과 추천 수당 지급 조건을 확인할 수 있어요.",
    example: "멘티 초대", work: null,
  },
};

export type Activity = keyof typeof activities;
