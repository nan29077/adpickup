import { BrandLogo } from "@/components/brand-logo";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, ChevronDown } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { roleHome } from "@/lib/routes";
import { creatorReferralReward, creatorSignupFee, won } from "@/lib/marketing";
import { DEFAULT_MIN_PAYOUT } from "@/lib/schema";
import { publicCampaigns } from "@/lib/public-campaigns";
import { SiteHeader } from "@/components/marketing/site-header";
import { BANNER_IMAGE_SLOTS, getSiteImage, MARGIN_IMAGE_SLOTS } from "@/lib/site-images";
import { ClipHero } from "@/components/marketing/clip-hero";
import { CampaignGallery } from "@/components/marketing/campaign-gallery";
import { activities } from "@/components/marketing/activities";
import { MembershipGuide } from "@/components/marketing/membership-guide";
import { SupportWidget } from "@/components/support/support-widget";
import { SiteBanners } from "@/components/site/site-content";
import { LegalFooter } from "@/components/site/legal-footer";
import "./sellerclip.css";

export const dynamic = "force-dynamic";

export default async function HomePage({searchParams}: { searchParams: Promise<{work?:string}> }) {
  const {work} = await searchParams;
  const user = await getCurrentUser();
  const db = getDb();
  const settings = db.settings;
  const dashboard = user ? roleHome(user.role) : null;

  const images = BANNER_IMAGE_SLOTS.map(slot => getSiteImage(slot, settings.site_image_selections).src);
  const studio = getSiteImage(MARGIN_IMAGE_SLOTS[0], settings.site_image_selections);
  const fee = creatorSignupFee(settings);
  const reward = creatorReferralReward(settings);
  const stats = settings.site_revenue_stats?.filter(s => String(s.value ?? "").trim());
  const minimum = settings.min_payout_amount ?? DEFAULT_MIN_PAYOUT;
  const faqs = [
    ["크리에이터로 시작하려면 무엇이 필요한가요?", "프로회원이나 운영자에게 받은 추천인 코드로 가입하세요. 가입 후에는 ‘내 SNS 계정’에서 활동할 채널을 등록하고 인증을 요청할 수 있어요."],
    ["캠페인마다 비용을 내야 하나요?", fee ? `프로회원 가입비는 1회 ${won(fee)}원입니다. 이후 캠페인에 지원할 때마다 참가비를 내지 않아요. AI 숏츠 제작용 크레딧은 필요한 경우에만 별도로 충전합니다.` : "현재 크리에이터 가입비와 캠페인 참가비는 없습니다. AI 제작 크레딧은 별도입니다."],
    ...(fee ? [["가입비 결제 화면은 어디에서 다시 열 수 있나요?", "일반회원으로 로그인한 뒤 대시보드의 ‘프로회원으로 전환하기’에서 ‘가입비 결제하기’를 누르세요. 입금 대기 중이라면 ‘기존 가상계좌 확인’으로 이어서 진행하거나 ‘상품권 충전’으로 바꿀 수 있어요. 처음부터 다시 시작하려면 ‘결제 취소’를 누르고 ‘취소하고 다시 선택’을 확인하세요."]] : []),
    ["제작과 배포는 어떻게 다른가요?", "제작에 참여하면 브랜드의 요청에 따라 새 영상을 만들어 제출합니다. 배포는 인증된 블로그에 글을 쓰거나 Instagram 피드 또는 숏폼 채널에 게시한 뒤 공개 링크를 제출합니다."],
    ["영상 없이도 참여할 수 있나요?", "블로그와 Instagram 피드 배포는 영상 파일이 필요 없어요. 내 SNS 계정에 채널을 등록하고 인증을 받은 후 사진, 문구와 키워드 조건을 확인하세요."],
    ["수익은 언제 받을 수 있나요?", `작업이 승인되면 지갑에 수익이 적립돼요. 지급 가능 잔액이 ${won(minimum)}원 이상이면 ‘수익 / 출금’에서 신청할 수 있어요. 신청 후에는 같은 화면에서 승인과 지급 상태를 확인하세요.`],
    ...(reward && fee && settings.referral_system_enabled ? [["추천 수당은 언제 적립되나요?", `내가 직접 초대한 멘티가 가입비 결제를 마치면 ${won(reward)}원이 한 번 지급 대기로 기록됩니다. 운영자가 지급 처리하면 출금 가능한 잔액에 반영돼요.`]] : []),
    ["대행사도 이용할 수 있나요?", "네. 대행사로 가입하면 가입비 없이 포인트를 충전해 광고를 등록할 수 있어요. 운영팀이 승인하면 크리에이터 모집이 시작되고, 선발과 검수는 대행사가 직접 합니다."],
    ["작업물은 누가 검수하나요?", "캠페인을 등록한 애드픽업 운영자나 대행사가 캠페인의 요건을 기준으로 신청자를 선발하고 결과물을 확인합니다. 수정 요청과 승인 내역은 내 참여 캠페인에서 확인하세요."],
  ];
  const steps = (settings.site_howto_blocks || []).filter(b => b.role !== "advertiser" && b.title).sort((a,b)=>a.step-b.step);
  return <div className="sellerclip">
    <SiteHeader user={user} db={db}/>
    <main>
      {settings.site_announcement && <div className="announcement">{settings.site_announcement}</div>}
      <ClipHero images={images} dashboard={dashboard}/>
      <SiteBanners banners={db.settings.site_banners}/>
      <CampaignGallery items={publicCampaigns(db)} key={work} role={user?.role ?? null} initialWork={work}/>
      <section className="programs" id="income">
        <div className="wrap">
          <p className="kicker">활동별 수익 가이드</p>
          <h2>나에게 맞는 활동을 찾아보세요</h2>
          <p className="program-lead">작업 예시부터 제출 방법, 보상 기준까지 활동별로 비교해 보세요.</p>
          <div className="program-grid">
            {Object.entries(activities).map(([path, { Icon, title, image, summary, example }]) => <Link href={`/revenue/${path}`} key={path}>
              <div className="program-photo"><Image fill unoptimized alt="" src={image}/></div>
              <div className="program-info">
                <h3><Icon size={22} aria-hidden/>{title}</h3>
                <p>{summary}</p>
                <span>{example} 예시 보기 <ArrowUpRight size={17}/></span>
              </div>
            </Link>)}
          </div>
          {!!stats?.length && <dl className="site-stats" aria-label="숫자로 보는 애드픽업">{stats.map(s => <div key={s.key}><dt>{s.label}</dt><dd>{s.value}{s.suffix}</dd></div>)}</dl>}
        </div>
      </section>
      <section className="wrap guide" id="guide">
        <div className="studio"><Image fill unoptimized src={studio.src} alt={studio.id === "default" ? "라벤더색 제품을 카메라로 촬영하는 크리에이터" : studio.label}/></div>
        <div>
          <p className="kicker">이용 방법</p>
          <h2>첫 캠페인, 이렇게 시작하세요</h2>
          <ol>{steps.map((step,i) => <li key={i}>
            <span>{i+1}</span><div><h3>{step.title}</h3><p>{step.description}</p></div>
          </li>)}</ol>
          <a className="text-link" href="/adpickup-guide-creator.pdf" download>크리에이터 가이드 받기 <ArrowRight size={17}/></a>
        </div>
      </section>
      <MembershipGuide db={db} user={user}/>
      <section className="wrap agency-pitch" id="agency">
        <div>
          <p className="kicker">대행사 안내</p>
          <h2>광고를 맡길 크리에이터를 찾고 있나요?</h2>
          <p>블로그 글, Instagram 피드, 숏폼 제작과 배포를 건별 단가로 등록하세요. 가입비 없이 쓴 만큼만 포인트로 결제합니다.</p>
          <Link className="agency-pitch-link" href={user?.role === "advertiser" ? "/agency/campaigns/new" : "/signup?type=agency"}>
            {user?.role === "advertiser" ? "광고 등록하기" : "대행사로 가입하기"} <ArrowRight size={17}/>
          </Link>
        </div>
        <ol>
          <li><b>포인트 충전</b><span>가상계좌나 상품권으로 충전합니다. 1P는 1원이에요.</span></li>
          <li><b>광고 등록</b><span>유형과 건수, 일정, 작업 가이드를 정하면 운영팀이 확인합니다.</span></li>
          <li><b>선발과 검수</b><span>신청한 크리에이터를 고르고 결과물을 확인합니다.</span></li>
          <li><b>정산</b><span>완료되지 않은 분량은 포인트로 돌려받습니다.</span></li>
        </ol>
      </section>
      <section className="wrap questions" id="faq">
        <div><p className="kicker">FAQ</p><h2>자주 묻는 질문</h2>
          <Link className="question-contact" href="/contact">
            <Image width={600} height={400} unoptimized src="/images/site-presets/talk.webp" alt=""/>
            <span>이메일로 문의하기 <ArrowUpRight size={18}/></span>
          </Link>
          <SupportWidget isAuthenticated={!!user} audience={user?.role === "advertiser" ? "agency" : user?.role === "creator" ? "creator" : undefined}/>
        </div>
        <div>{faqs.map(([q,a]) => <details name="faq" key={q}>
          <summary>{q}<ChevronDown size={20}/></summary><p>{a}</p>
        </details>)}</div>
      </section>
    </main>
    <footer className="clip-footer">
      <div className="wrap">
        <div className="footer-main">
          <Link className="sc-site-logo" href="/"><BrandLogo /></Link>
          <nav aria-label="서비스 안내"><a href="/adpickup-guide-creator.pdf" download>크리에이터 소개서</a><Link href="/revenue/referral">멘토와 멘티</Link><Link href="/signup?type=agency">대행사 가입</Link></nav>
        </div>
        <LegalFooter tone="light"/>
        <p>© AdPickup. All rights reserved.</p>
      </div>
    </footer>
  </div>;
}
