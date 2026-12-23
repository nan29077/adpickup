import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ChevronRight } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { roleHome } from "@/lib/routes";
import { creatorReferralReward, creatorSignupFee, won } from "@/lib/marketing";
import { LegalFooter } from "@/components/site/legal-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { SupportWidget } from "@/components/support/support-widget";
import "@/app/sellerclip.css";
import "./revenue-guide.css";

const guides = {
  blog: {
    title:"블로그 배포", heading:"사진과 글로 나만의 사용기를 남겨 보세요",
    description:"방문 후기부터 제품 리뷰까지, 내 블로그에 어울리는 주제를 찾아보세요. 영상 없이 사진과 글로 참여할 수 있습니다.",
    photo:"margin-daylight-loft", path:"/creator/campaigns?work=blog",
    steps:[
      ["블로그 등록","내 SNS 계정에서 블로그를 고르고 블로그 홈 주소를 등록하세요. 운영자가 채널을 확인하면 신청할 수 있어요."],
      ["글과 사진 준비","브랜드의 키워드, 사진 수, 필수 문구를 확인하세요. 광고임을 밝히고 직접 경험한 내용을 내 말로 풀어내세요."],
      ["공개 글 주소 제출","블로그 홈 대신 공개된 글의 고유 주소를 제출하세요. 운영자 승인 후 수익 내역에서 지급액을 확인하세요."],
    ],
    note:"승인된 게시물 1건 기준입니다. 모집 공고에서 게시 유지 기간과 등록 당시의 단가를 확인하세요.",
  },
  instagram: {
    title:"Instagram 배포", heading:"내 피드에 어울리는 브랜드를 만나세요",
    description:"사진과 글을 담은 피드부터 짧은 릴스까지, 채널 분위기와 제작 방식에 맞는 배포 일거리를 선택하세요.",
    photo:"margin-product-shoot", path:"/creator/campaigns?work=instagram",
    steps:[
      ["계정 인증","내 SNS 계정에서 Instagram 프로필을 등록하세요. 활동 중인 계정의 인증을 마친 뒤 배포에 신청하세요."],
      ["피드 또는 릴스 게시","피드 캠페인은 사진과 소개 글을, 릴스 캠페인은 배정된 영상을 게시하세요. 광고 표시와 태그를 확인하세요."],
      ["게시물 링크로 인증","게시물의 링크 복사 기능으로 주소를 제출하세요. 검수가 끝나면 캠페인 수익에서 결과를 확인할 수 있어요."],
    ],
    note:"피드와 릴스는 Instagram의 채널 단가를 적용합니다. 각 캠페인 등록 시점의 단가가 우선합니다.",
  },
  "ai-video": {
    title:"숏폼 영상 제작", heading:"한 편의 영상으로 제품의 매력을 전하세요",
    description:"브랜드의 요청을 읽고 촬영과 편집으로 나만의 이야기를 만드세요. AI 숏츠 기능이 열려 있다면 대본과 장면 제작에도 활용할 수 있어요.",
    photo:"banner-edit-and-publish", path:"/creator/campaigns",
    steps:[
      ["제작 요청 살펴보기","제품과 타깃, 영상 길이, 필수 문구와 납기일을 확인하고 제작에 지원하세요."],
      ["장면 구성과 촬영","첫 장면에 제품을 사용하는 상황을 보여 주세요. 사용 전후의 차이와 주요 기능을 짧은 장면으로 나누면 편집이 쉬워요."],
      ["납품하고 검수받기","음원과 이미지의 이용 권한을 확인한 뒤 완성한 영상을 제출하세요. 수정을 요청받으면 같은 작업에서 다시 제출할 수 있어요."],
    ],
    note:"등록 시점에 확정한 캠페인 단가를 우선 적용합니다. AI 음성·이미지 등 유료 기능은 사용 전에 필요한 크레딧을 확인하세요.",
  },
  "distribution": {
    title:"숏폼 배포", heading:"내 채널과 어울리는 브랜드를 소개하세요",
    description:"캠페인에 준비된 숏폼을 인증한 채널에 게시하고 링크를 제출하세요. 채널과 작업에 따라 배포 단가가 달라집니다.",
    photo:"banner-mobile-studio", path:"/creator/campaigns",
    steps:[
      ["채널 등록과 인증","내 SNS 계정에서 활동 중인 채널과 주소를 등록하고 인증을 완료하세요."],
      ["배포 캠페인 선택","모집 중인 플랫폼, 신청 조건과 남은 수량을 확인하세요. 제작과 배포가 함께 진행되면 영상 검수 후에 배포가 열립니다."],
      ["게시물 링크 제출","배정받은 영상과 필수 문구를 확인하고 게시하세요. 공개 상태의 게시물 주소를 제출하고 승인 결과를 확인합니다."],
    ],
    note:"한 건이 승인되었을 때의 채널별 기본 단가입니다. 실제 지급액은 캠페인 등록 시점의 단가를 따릅니다.",
  },
  "shorts-commerce": {
    title:"쇼츠 커머스", heading:"직접 고른 상품을 영상으로 추천하세요",
    description:"소개하고 싶은 상품을 고르고, 사용 장면과 구매 정보를 짧은 영상에 담아 보세요. 판매 내역과 예상 수수료는 대시보드에서 확인할 수 있어요.",
    photo:"banner-commerce", path:"/creator/shorts-commerce",
    steps:[
      ["판매 상품 고르기","상품 정보, 판매가와 상품별 수수료율을 함께 살펴보세요. 내 채널을 자주 보는 사람에게 필요한 상품인지 확인하세요."],
      ["사용 장면 소개하기","보여 주고 싶은 기능을 골라 실제 사용법을 촬영하세요. 구매 경로를 함께 안내하고 등록한 영상 정보를 확인하세요."],
      ["실적 확인하기","주문 상태와 수수료 내역을 확인하세요. 반품이나 취소가 발생하면 정산 대상이 달라질 수 있습니다."],
    ],
    note:"상품별 설정을 우선 적용합니다. 판매와 정산이 완료된 주문에 따라 수익이 달라집니다.",
  },
  "referral": {
    title:"친구 추천", heading:"함께 활동할 크리에이터를 초대하세요",
    description:"프로회원의 추천 코드로 새로운 크리에이터를 초대할 수 있어요. 친구에게 활동 방법과 가입 조건을 먼저 알려 주세요.",
    photo:"banner-creative-team", path:"/creator",
    steps:[
      ["내 추천 코드 확인하기","프로회원으로 전환하면 대시보드에서 내 추천 코드와 링크를 확인할 수 있어요."],
      ["친구에게 초대 링크 전달하기","추천 링크를 통해 가입하면 내 추천 코드가 자동으로 입력됩니다. 가입 전에 추천인이 맞는지 확인하세요."],
      ["추천 수당 확인하기","직접 추천한 크리에이터가 가입비 결제를 완료한 경우에만 수당이 한 번 발생합니다. 내 멘티 현황과 지갑에서 확인하세요."],
    ],
    note:"회원가입만으로는 수당이 발생하지 않습니다. 직접 추천한 회원의 결제에만 적용되며 운영자 코드는 제외됩니다.",
  },
};

export async function RevenueGuide({slug}: {slug:keyof typeof guides}) {
  const db = getDb();
  const user = await getCurrentUser();
  const {settings} = db;
  const guide = guides[slug];
  const fee = creatorSignupFee(settings);
  const payout = settings.referral_system_enabled && fee ? creatorReferralReward(settings) : 0;
  const rows = {
    "ai-video":settings.video_pricing_tiers.filter(t => t.amount>0).map(t => [t.label, won(t.amount)+"원"]),
    blog:settings.distribution_rates.filter(t => t.platform==="blog").map(t => [t.label,won(t.creator_payout)+"원"]),
    instagram:settings.distribution_rates.filter(t => t.platform==="instagram").map(t => [t.label,won(t.creator_payout)+"원"]),
    distribution:settings.distribution_rates.filter(t => t.platform!=="blog").map(t => [t.label, won(t.creator_payout)+"원"]),
    "shorts-commerce":[["기본 판매 수수료율", (settings.shorts_commerce_default_commission_rate ?? 10)+"%"]],
    referral:[["추천 결제 1건",payout ? won(payout)+"원" : "지급 안 함"]],
  }[slug];
  return <div className="sellerclip">
    <SiteHeader user={user} db={db}/>
    <main className="wrap revenue-guide">
      <nav className="guide-links" aria-label="수익 가이드">
        {Object.entries(guides).map(([key,item]) => <Link key={key} href={`/revenue/${key}`} aria-current={key === slug ? "page":undefined}>{item.title}</Link>)}
      </nav>
      <section className="intro">
        <div>
          <p className="kicker">{guide.title}</p><h1>{guide.heading}</h1><p>{guide.description}</p>
          <Link className="clip-button primary" href={!user ? "/signup?role=creator" : user.role === "creator" ? guide.path : roleHome(user.role)}>
            {user ? "대시보드에서 확인하기" : "크리에이터 가입하기"} <ArrowRight size={18}/>
          </Link>
        </div>
        <div className="studio"><Image fill priority unoptimized alt="" src={`/images/site-presets/${guide.photo}.jpg`}/></div>
      </section>
      <section className="guide">
        <div>
          <h2>참여 방법</h2>
          <ol>{guide.steps.map(([title,text],i) => <li key={title}>
            <span>{i+1}</span><div><h3>{title}</h3><p>{text}</p></div>
          </li>)}</ol>
        </div>
        <aside>
          <h2>수익 기준</h2>
          <dl>{rows.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <p>{guide.note}</p>
          <p>{fee ? `프로회원 가입비는 ${won(fee)}원이며 수익은 보장되지 않습니다.` : "현재 크리에이터 가입비는 없습니다."}</p>
          <Link className="text-link" href={slug==="blog" || slug==="instagram" ? "/?work=" + slug + "#campaigns" : "/#campaigns"}>모집 중인 캠페인 <ChevronRight size={16}/></Link>
        </aside>
      </section>
    </main>
    <footer className="clip-footer"><div className="wrap"><LegalFooter tone="light"/><p>© AdPickup. All rights reserved.</p></div></footer>
    <SupportWidget isAuthenticated={!!user}/>
  </div>;
}
