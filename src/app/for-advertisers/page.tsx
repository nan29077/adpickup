import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, Film, Megaphone, Clapperboard, Users } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getSiteShareImage, getSiteUrl } from "@/lib/share-metadata";
import { isCampaignActive } from "@/lib/campaign-workflow";
import { getSiteImage, MARGIN_IMAGE_SLOTS } from "@/lib/site-images";
import { SiteHeader } from "@/components/marketing/site-header";
import { LegalFooter } from "@/components/site/legal-footer";
import { SupportWidget } from "@/components/support/support-widget";
import "../sellerclip.css";
import "./advertisers.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const shareImage = getSiteShareImage(await getSiteUrl());
  return {
    title: "광고주 센터",
    description:
      "SellerClip 광고주 센터 - 숏폼 배포 광고, AI 영상 제작 의뢰, 캠페인으로 브랜드를 알리세요.",
    alternates: { canonical: "/for-advertisers" },
    openGraph: {
      title: "광고주 센터 · SellerClip",
      description: "숏폼 배포 광고, AI 영상 제작 의뢰, 캠페인으로 브랜드를 알리세요.",
      url: "/for-advertisers",
      images: [shareImage],
    },
    twitter: {
      card: "summary_large_image",
      title: "광고주 센터 · SellerClip",
      description: "숏폼 배포 광고, AI 영상 제작 의뢰, 캠페인으로 브랜드를 알리세요.",
      images: [shareImage],
    },
  };
}

function liveStats(db: ReturnType<typeof getDb>) {
  const monthKey = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit" }).format(new Date());
  const kstMonth = (iso: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit" }).format(new Date(iso));
  const parts = db.campaign_participations ?? [];
  const completed = parts.filter((p) => p.status === "completed");
  const n = (v: number) => v.toLocaleString("ko-KR");
  return [
    { label: "진행 중인 캠페인", value: `${n(db.ad_campaigns.filter(isCampaignActive).length)}건` },
    { label: "이번 달 완료된 작업", value: `${n(completed.filter((p) => kstMonth(p.updated_at) === monthKey).length)}건` },
    { label: "활동 크리에이터", value: `${n(db.profiles.filter((p) => p.role === "creator" && p.status === "active").length)}명` },
    { label: "누적 완료된 작업", value: `${n(completed.length)}건` },
  ];
}

const offerings = [
  { Icon: Film, title: "숏폼 제작", text: "상품의 특징과 원하는 장면을 적어 크리에이터에게 영상을 의뢰하세요." },
  { Icon: Megaphone, title: "채널 배포", text: "보유 중인 영상을 유튜브, 인스타그램, 틱톡, 페이스북에 배포할 수 있어요." },
  { Icon: Clapperboard, title: "제작부터 배포까지", text: "먼저 영상을 제작하고 검수가 끝나면 원하는 채널에 게시해요." },
  { Icon: Users, title: "참여자 관리", text: "지원한 크리에이터를 확인하고 작업별로 납품 파일과 게시 링크를 검토하세요." },
];

export default async function ForAdvertisersPage() {
  const user = await getCurrentUser();
  const db = getDb();
  const advertiser = user?.role === "advertiser";
  const photo = getSiteImage(MARGIN_IMAGE_SLOTS[1], db.settings.site_image_selections);
  const stats = liveStats(db);
  const reported = db.settings.site_revenue_stats?.find(item => item.key === "creators" && String(item.value ?? "").trim());
  if (reported) stats[2] = {label: reported.label, value: reported.value + reported.suffix};
  return <div className="sellerclip">
    <SiteHeader user={user} db={db}/>
    <main>
      <section className="ad-hero">
        <div className="wrap">
          <div>
            <p className="kicker">셀러클립 광고주 센터</p>
            <h1>우리 브랜드의 이야기,<br/><em>숏폼으로 만나보세요</em></h1>
            <p>크리에이터의 시선으로 상품을 소개하세요.<br/>영상 제작, 채널 배포, 결과 확인까지 한곳에서 진행합니다.</p>
            <div className="hero-actions">
              <Link className="clip-button primary" href={advertiser ? "/advertiser/campaigns/new" : "#types"}>{advertiser ? "캠페인 만들기" : "광고주 시작하기"}<ArrowRight size={18}/></Link>
              <a className="clip-button secondary" href="/sellerclip-guide-advertiser.pdf" download>소개서 받기</a>
            </div>
          </div>
          <div className="ad-photo"><Image src={photo.src} alt="숏폼 캠페인을 준비하는 브랜드 팀" fill priority unoptimized/></div>
        </div>
      </section>
      <section className="wrap" id="benefits">
        <dl className="site-stats">{stats.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>
      </section>
      <section className="programs">
        <div className="wrap">
          <p className="kicker">서비스 소개</p><h2>지금 필요한 작업부터 시작하세요</h2>
          <div className="program-grid">{offerings.map(({Icon,title,text}) =>
            <a href="#process" key={title}><span><Icon/></span><ArrowUpRight className="more"/><h3>{title}</h3><p>{text}</p></a>)}
          </div>
        </div>
      </section>
      <section className="wrap guide" id="process">
        <div className="studio"><Image src="/images/site-presets/banner-mobile-studio.jpg" alt="스마트폰으로 숏폼을 촬영하는 크리에이터" fill unoptimized/></div>
        <div>
          <p className="kicker">진행 과정</p><h2>캠페인 운영은 이렇게 진행돼요</h2>
          <ol>
            <li><span>1</span><div><h3>예산과 채널 정하기</h3><p>포인트를 충전하고 제작 길이와 채널별 배포 건수를 선택해 예상 비용을 확인하세요.</p></div></li>
            <li><span>2</span><div><h3>브랜드 요청서 작성하기</h3><p>상품 정보, 필수 장면과 마감일을 등록하세요. 등록 시 비용이 차감되며 관리자 검토를 거쳐 공개됩니다.</p></div></li>
            <li><span>3</span><div><h3>참여자와 결과물 확인하기</h3><p>대시보드에서 참여 현황과 제작 영상, 채널별 게시 증빙을 확인하세요.</p></div></li>
          </ol>
          <a className="text-link" href="/sellerclip-guide-advertiser.pdf" download>광고주 가이드 받기 <ArrowRight size={17}/></a>
        </div>
      </section>
      <section className="wrap ad-types" id="types">
        <h2>가입할 광고주 유형을 선택하세요</h2>
        <div className="ad-options">
          {[
            ["execution_company","실행사","캠페인을 직접 운영하고 추천 코드로 대행사를 초대할 수 있습니다. 연결된 대행사의 집행 내역과 수수료를 확인하세요."],
            ["agency","대행사","실행사 코드로 연결하거나 추천인 없이 시작하세요. 담당 브랜드별로 캠페인을 만들고 포인트와 결과를 관리합니다."],
          ].map(([type,title,copy]) => <article key={type}>
            <h3>{title}</h3><p>{copy}</p>
            <Link className="text-link" href={advertiser ? "/advertiser" : `/signup?role=advertiser&type=${type}`}>
              {advertiser ? "광고주 대시보드" : `${title}로 가입하기`} <ArrowRight size={17}/>
            </Link>
          </article>)}
        </div>
      </section>
    </main>
    <footer className="clip-footer"><div className="wrap"><LegalFooter tone="light"/><p>© SellerClip. All rights reserved.</p></div></footer>
    <SupportWidget isAuthenticated={!!user}/>
  </div>;
}
