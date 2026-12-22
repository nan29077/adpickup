import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, ChevronDown, CirclePlay, Megaphone, ShoppingBag, Users } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { roleHome } from "@/lib/routes";
import { creatorReferralReward, creatorSignupFee, won } from "@/lib/marketing";
import { publicCampaigns } from "@/lib/public-campaigns";
import { SiteHeader } from "@/components/marketing/site-header";
import { BANNER_IMAGE_SLOTS, getSiteImage, MARGIN_IMAGE_SLOTS } from "@/lib/site-images";
import { ClipHero } from "@/components/marketing/clip-hero";
import { CampaignGallery } from "@/components/marketing/campaign-gallery";
import { SupportWidget } from "@/components/support/support-widget";
import { SiteBanners } from "@/components/site/site-content";
import { LegalFooter } from "@/components/site/legal-footer";
import "./sellerclip.css";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  const db = getDb();
  const settings = db.settings;
  const dashboard = user ? roleHome(user.role) : null;

  const images = BANNER_IMAGE_SLOTS.map(slot => getSiteImage(slot, settings.site_image_selections).src);
  const studio = getSiteImage(MARGIN_IMAGE_SLOTS[0], settings.site_image_selections);
  const fee = creatorSignupFee(settings);
  const reward = creatorReferralReward(settings);
  const stats = settings.site_revenue_stats?.filter(s => String(s.value ?? "").trim());
  const programs = [
    { Icon: CirclePlay, title: "숏폼 영상 제작", text: "브랜드가 요청한 영상을 만들고 검수가 끝나면 제작비를 받아요.", path: "ai-video" },
    { Icon: Megaphone, title: "SNS 배포", text: "내 채널과 잘 맞는 영상을 골라 게시하고 링크로 인증해요.", path: "distribution" },
    { Icon: ShoppingBag, title: "쇼츠 커머스", text: "영상으로 상품을 소개하고 판매 실적에 따라 수수료를 받아요.", path: "shorts-commerce" },
    { Icon: Users, title: "친구 추천", text: "내 추천 코드를 공유하고 추천 수당 지급 조건을 확인해 보세요.", path: "referral" },
  ];
  const faqs = [
    ["크리에이터로 시작하려면 무엇이 필요한가요?", "프로회원이나 운영자에게 받은 추천인 코드로 가입하세요. 가입 후에는 내 정보에서 활동할 SNS 계정을 등록하고 인증할 수 있어요."],
    ["캠페인 참여에 비용이 드나요?", fee ? `일반회원은 가입 후 대시보드와 프로필을 이용할 수 있습니다. 캠페인 참여와 출금은 가입비 ${won(fee)}원을 결제하고 프로회원으로 전환한 뒤 이용할 수 있어요. AI 제작 크레딧은 별도입니다.` : "현재 크리에이터 가입비는 없습니다. AI 제작 크레딧은 별도입니다."],
    ["제작과 배포는 어떻게 다른가요?", "제작에 참여하면 브랜드의 요청에 따라 새 영상을 만들어 제출합니다. 배포에 참여하면 준비된 영상을 인증받은 내 채널에 게시한 뒤 게시물 링크를 제출합니다."],
    ["수익은 언제 받을 수 있나요?", "제출한 작업이 승인되면 지갑에 수익이 반영됩니다. 출금 가능한 잔액이 최소 금액 이상이면 수익·출금 메뉴에서 신청하세요. 실제 수익은 참여한 캠페인과 승인 건수에 따라 달라집니다."],
    ...(reward && fee && settings.referral_system_enabled ? [["추천 수당은 언제 적립되나요?", `내 코드로 가입한 크리에이터가 가입비 결제를 완료하면 ${won(reward)}원이 한 번 적립됩니다. 가입만으로는 지급되지 않습니다.`]] : []),
    ["브랜드 캠페인은 어떻게 등록하나요?", "광고주로 가입한 뒤 포인트를 충전하세요. 캠페인 만들기에서 요청할 작업과 채널, 모집 기간을 정하고 등록하면 관리자 검토 후 공개됩니다."],
  ];
  const steps = (settings.site_howto_blocks || []).filter(b => b.role !== "advertiser" && b.title).sort((a,b)=>a.step-b.step);
  return <div className="sellerclip">
    <SiteHeader user={user} db={db}/>
    <main>
      {settings.site_announcement && <div className="announcement">{settings.site_announcement}</div>}
      <ClipHero images={images} dashboard={dashboard}/>
      <SiteBanners banners={db.settings.site_banners}/>
      <CampaignGallery items={publicCampaigns(db)} role={user?.role ?? null}/>
      <section className="programs" id="income">
        <div className="wrap">
          <p className="kicker">수익 가이드</p>
          <h2>나에게 맞는 활동을 찾아보세요</h2>
          <div className="program-grid">
            {programs.map(({ Icon, title, text, path }) => <Link href={`/revenue/${path}`} key={path}>
              <span><Icon size={25}/></span><ArrowUpRight className="more" size={20}/>
              <h3>{title}</h3><p>{text}</p>
            </Link>)}
          </div>
          {!!stats?.length && <dl className="site-stats" aria-label="숫자로 보는 셀러클립">{stats.map(s => <div key={s.key}><dt>{s.label}</dt><dd>{s.value}{s.suffix}</dd></div>)}</dl>}
        </div>
      </section>
      <section className="wrap guide" id="guide">
        <div className="studio"><Image fill unoptimized src={studio.src} alt="숏폼 영상을 촬영하는 작업 공간"/></div>
        <div>
          <p className="kicker">이용 방법</p>
          <h2>첫 캠페인, 이렇게 시작하세요</h2>
          <ol>{steps.map((step,i) => <li key={i}>
            <span>{i+1}</span><div><h3>{step.title}</h3><p>{step.description}</p></div>
          </li>)}</ol>
          <a className="text-link" href="/sellerclip-guide-creator.pdf" download>크리에이터 가이드 받기 <ArrowRight size={17}/></a>
        </div>
      </section>
      <section className="wrap brand-box">
        <div><p>광고주 센터</p><h2>우리 브랜드를 알릴 숏폼이 필요하신가요?</h2>
        <p>캠페인 등록부터 크리에이터 선정, 결과 확인까지 한곳에서 진행하세요.</p></div>
        <Link href="/for-advertisers" className="clip-button secondary">광고주 센터 바로가기 <ArrowUpRight size={19}/></Link>
      </section>
      <section className="wrap questions" id="faq">
        <div><p className="kicker">FAQ</p><h2>자주 묻는 질문</h2></div>
        <div>{faqs.map(([q,a]) => <details name="faq" key={q}>
          <summary>{q}<ChevronDown size={20}/></summary><p>{a}</p>
        </details>)}</div>
      </section>
    </main>
    <footer className="clip-footer">
      <div className="wrap">
        <div className="footer-main">
          <Link className="sc-site-logo" href="/">SellerClip</Link>
          <nav aria-label="서비스 안내"><a href="/sellerclip-guide-creator.pdf" download>크리에이터 소개서</a><a href="/sellerclip-guide-advertiser.pdf" download>광고주 소개서</a><Link href="/for-advertisers">광고주 센터</Link></nav>
        </div>
        <LegalFooter tone="light"/>
        <p>© SellerClip. All rights reserved.</p>
      </div>
    </footer>
    <SupportWidget isAuthenticated={!!user} />
  </div>;
}
