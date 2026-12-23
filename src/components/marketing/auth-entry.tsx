import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

const features = {
  login: {
    image: "banner-first-shoot.jpg",
    heading: <>내 콘텐츠와 어울리는<br />캠페인을 찾아보세요</>,
    description: "블로그 후기부터 숏폼 영상까지, 평소 즐겨 만드는 콘텐츠에 맞춰 모집 조건과 보상을 살펴보세요.",
    href: "/#campaigns", link: "캠페인 둘러보기",
  },
  signup: {
    image: "banner-creative-team.jpg",
    heading: <>첫 캠페인을 위한<br />채널 준비하기</>,
    description: "가입 후 ‘내 SNS 계정’에 블로그나 SNS 주소를 등록하세요. 채널 인증을 마치면 배포 캠페인에 쓸 수 있어요.",
    href: "/#guide", link: "첫 캠페인 참여 방법",
  },
  recovery: {
    image: "talk.webp",
    heading: <>인증 메일이<br />도착하지 않았나요?</>,
    description: "가입할 때 사용한 이메일 주소가 맞는지 확인하고 스팸함도 살펴보세요. 그래도 메일이 오지 않으면 고객센터에 문의해 주세요.",
    href: "/contact", link: "이메일로 문의하기",
  },
  payment: {
    image: "banner-creative-team.jpg",
    heading: <>가입비와 크레딧은<br />어떻게 다른가요?</>,
    description: "가입비는 프로회원으로 전환할 때 한 번 결제해요. AI 숏츠 크레딧은 AI 제작 기능을 이용할 때 별도로 충전하는 금액이에요.",
    href: "/#membership", link: "가입·결제 안내",
  },
  points: {
    image: "banner-creative-team.jpg",
    heading: <>포인트는<br />언제 차감되나요?</>,
    description: "충전한 포인트는 광고를 등록할 때 광고 금액만큼 차감돼요. 광고가 반려되거나 완료되지 않은 분량이 있으면 포인트로 돌려드려요.",
    href: "/refund", link: "포인트 환불 기준",
  },
};

export function AuthEntry({ mode, children }: { mode: keyof typeof features; children: ReactNode }) {
  const feature = features[mode];
  return (
    <div className="sc-auth-entry">
      <aside className="sc-auth-feature">
        <Image src={`/images/site-presets/${feature.image}`} width={900} height={600} unoptimized loading="eager" alt="" />
        <h2>{feature.heading}</h2>
        <p>{feature.description}</p>
        <Link href={feature.href} target="_blank" rel="noopener">
          {feature.link} <ArrowUpRight size={17} aria-hidden />
          <span className="sr-only">새 창에서 열기</span>
        </Link>
      </aside>
      {children}
    </div>
  );
}
