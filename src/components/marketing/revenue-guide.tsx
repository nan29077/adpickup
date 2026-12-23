import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, ChevronRight, CircleCheck } from "lucide-react";
import { activities, type Activity } from "./activities";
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
    heading:"사진과 글로 나만의 사용기를 남겨 보세요",
    description:"카페 방문기부터 제품 리뷰까지, 블로그에 어울리는 주제를 골라보세요. 사진과 글만으로 참여할 수 있어요.",
    exampleTitle:"카페 리뷰는 자리부터 메뉴까지",
    preview:"/images/site-presets/blog.webp", caption:"카페 테이블 위의 라테와 크루아상, 사진과 카메라",
    tips:[
      ["첫 사진", "창가 자리와 테이블 간격이 함께 보이게 찍어 보세요. 혼자 가도 편한지 한눈에 알 수 있어요."],
      ["메뉴 소개", "라테와 크루아상을 한 화면에 담고, 커피의 고소함이나 빵의 바삭한 식감처럼 직접 느낀 점을 적어 보세요."],
      ["마무리", "방문한 시간대와 대기 시간을 적고, 누구와 다시 오고 싶은지 이유를 한 줄 덧붙이세요."],
    ],
    check:"로그아웃한 창에서 글 주소를 열어 사진과 본문이 끝까지 보이는지 확인하세요.",
    steps:[
      ["블로그 등록","내 SNS 계정에서 블로그를 고르고 블로그 홈 주소를 등록하세요. 운영자가 채널을 확인하면 신청할 수 있어요."],
      ["글과 사진 준비","브랜드의 키워드, 사진 수, 필수 문구를 확인하세요. 광고임을 밝히고 직접 경험한 내용을 내 말로 풀어내세요."],
      ["공개 글 주소 제출","블로그 홈 대신 공개된 글의 고유 주소를 제출하세요. 운영자 승인 후 수익 내역에서 지급액을 확인하세요."],
    ],
    note:"승인된 게시물 1건 기준입니다. 모집 공고에서 게시 유지 기간과 등록 당시의 단가를 확인하세요.",
  },
  instagram: {
    heading:"내 피드에 어울리는 브랜드를 만나세요",
    description:"직접 찍은 사진과 글을 담는 피드, 배정받은 영상을 올리는 릴스. 내 계정에 맞는 방식을 선택하세요.",
    exampleTitle:"립 컬러 두 가지를 한눈에",
    preview:"/images/site-presets/instagram.webp", caption:"체리와 함께 연출한 분홍색과 코랄색 립 제품",
    tips:[
      ["첫 장", "두 가지 색상을 같은 빛 아래 나란히 놓고 찍어 보세요. 배경을 단순하게 하면 색 차이가 잘 보여요."],
      ["다음 장", "각 색을 한 번과 두 번 발랐을 때의 차이를 같은 각도에서 담아 보세요."],
      ["캡션", "실제로 사용해 본 느낌과 어울렸던 메이크업을 적은 뒤 공고의 필수 문구와 태그를 넣으세요."],
    ],
    check:"신청한 계정에 게시했는지 확인하고 프로필 주소 대신 해당 피드나 릴스의 링크를 복사하세요.",
    steps:[
      ["계정 인증","내 SNS 계정에서 Instagram 프로필을 등록하세요. 활동 중인 계정의 인증을 마친 뒤 배포에 신청하세요."],
      ["피드 또는 릴스 게시","피드 캠페인은 사진과 소개 글을, 릴스 캠페인은 배정된 영상을 게시하세요. 광고 표시와 태그를 확인하세요."],
      ["게시물 링크로 인증","게시물의 링크 복사 기능으로 주소를 제출하세요. 검수가 끝나면 캠페인 수익에서 결과를 확인할 수 있어요."],
    ],
    note:"피드와 릴스는 Instagram의 채널 단가를 적용합니다. 각 캠페인 등록 시점의 단가가 우선합니다.",
  },
  "ai-video": {
    heading:"한 편의 영상으로 제품의 매력을 전하세요",
    description:"브랜드의 요청에 맞춰 직접 촬영하고 편집한 영상을 제출하세요. AI 숏츠가 열려 있다면 대본과 장면 제작에도 활용할 수 있어요.",
    exampleTitle:"오렌지 한 잔으로 채우는 15초",
    preview:"orange", caption:"오렌지 음료의 색과 얼음을 담은 5초 무음 영상",
    tips:[
      ["0–3초", "얼음을 잔에 떨어뜨리는 장면으로 시작해요. 부딪히는 소리와 함께 화면을 전환해 보세요."],
      ["3–10초", "오렌지 과즙이 얼음 사이로 퍼지는 모습을 가까이 담고, 옆에서 찍은 장면과 이어 붙여요."],
      ["10–15초", "완성된 음료와 오렌지 조각을 한 화면에 담아요. 음료의 색이 잘 보이도록 문구는 여백에 넣으세요."],
    ],
    check:"최종 영상의 길이와 화면 비율이 공고에 맞는지, 소리를 꺼도 핵심 문구가 읽히는지 확인하세요.",
    steps:[
      ["제작 요청 살펴보기","제품과 타깃, 영상 길이, 필수 문구와 납기일을 확인하고 제작에 지원하세요."],
      ["장면 구성과 촬영","첫 장면에 제품을 사용하는 상황을 보여 주세요. 사용 전후의 차이와 주요 기능을 짧은 장면으로 나누면 편집이 쉬워요."],
      ["납품하고 검수받기","음원과 이미지의 이용 권한을 확인한 뒤 완성한 영상을 제출하세요. 수정을 요청받으면 같은 작업에서 다시 제출할 수 있어요."],
    ],
    note:"등록 시점에 확정한 캠페인 단가를 우선 적용합니다. AI 음성·이미지 등 유료 기능은 사용 전에 필요한 크레딧을 확인하세요.",
  },
  "distribution": {
    heading:"준비된 숏폼을 내 채널에 소개하세요",
    description:"검수를 마친 영상을 배정받아 내 채널에 게시하세요. 채널마다 배포 단가가 다르니 지원 전에 확인해 보세요.",
    exampleTitle:"러닝화 영상을 쇼츠로 소개하기",
    preview:"sneaker", caption:"푸른 배경 위에 러닝화를 담은 5초 무음 영상",
    tips:[
      ["영상 확인", "배정받은 러닝화 영상을 끝까지 보고 실제로 보이는 소재와 디자인을 메모하세요."],
      ["제목과 설명", "‘출근길에도 가볍게 매치하는 러닝화’처럼 시청자가 관심을 가질 상황을 제목에 담아 보세요."],
      ["공개와 인증", "배정받은 채널과 영상이 맞는지 확인한 뒤 게시하세요. 공개된 쇼츠의 공유 메뉴에서 링크를 복사해요."],
    ],
    check:"예약 게시를 했다면 실제로 공개된 후에 제출하세요. 공고에 명시된 게시 유지 기간도 확인하세요.",
    steps:[
      ["채널 등록과 인증","내 SNS 계정에서 활동 중인 채널과 주소를 등록하고 인증을 완료하세요."],
      ["배포 캠페인 선택","모집 중인 플랫폼, 신청 조건과 남은 수량을 확인하세요. 제작과 배포가 함께 진행되면 영상 검수 후에 배포가 열립니다."],
      ["게시물 링크 제출","배정받은 영상과 필수 문구를 확인하고 게시하세요. 공개 상태의 게시물 주소를 제출하고 승인 결과를 확인합니다."],
    ],
    note:"한 건이 승인되었을 때의 채널별 기본 단가입니다. 실제 지급액은 캠페인 등록 시점의 단가를 따릅니다.",
  },
  "shorts-commerce": {
    heading:"내 쇼츠에서 소개한 상품을 연결하세요",
    description:"직접 만든 YouTube 쇼츠에 어울리는 상품을 골라보세요. 상품을 연결하기 전에 판매가와 예상 수수료를 확인할 수 있어요.",
    exampleTitle:"출근길 헤드폰을 소개한다면",
    preview:"/images/site-presets/banner-commerce.jpg", caption:"노란 배경 위의 무선 헤드폰",
    tips:[
      ["사용 장면", "집을 나서며 헤드폰을 쓰는 순간부터 가방에 넣는 모습까지, 일상에서 쓰는 순서대로 찍어 보세요."],
      ["제품 정보", "착용감은 직접 느낀 대로 설명하고, 무게나 재생 시간 같은 수치는 상품 정보와 대조하세요."],
      ["상품 연결", "쇼츠 주소를 등록하고 영상과 상품 정보에서 헤드폰의 모델과 색상이 같은지 확인한 뒤 연결하세요."],
    ],
    check:"영상에 상품을 연결하면 예상 수익을 볼 수 있어요. 실제 적립 내역은 배송 완료 후 지갑에서 확인하세요.",
    steps:[
      ["운영 채널 등록","‘내 SNS 계정’에서 쇼츠 커머스에 사용할 운영용 YouTube 채널을 등록하세요."],
      ["쇼츠와 상품 연결","본인이 올린 쇼츠의 링크를 등록하고 영상에 나온 상품을 골라 연결하세요."],
      ["판매 수수료 확인","시청자는 외부 쇼핑몰에서 결제해요. 운영자가 주문을 등록하고 배송 완료로 처리하면 지갑에 수수료가 적립돼요."],
    ],
    note:"주문 판매 금액에 상품별 수수료율을 곱해 계산합니다. 상품마다 적용되는 비율이 다를 수 있어요.",
  },
  "referral": {
    heading:"함께 활동할 크리에이터를 초대하세요",
    description:"프로회원은 추천 링크로 친구를 초대할 수 있어요. 멘토로서 친구에게 어울리는 활동과 가입 조건을 알려 주세요.",
    exampleTitle:"블로그를 쓰는 친구에게 보내는 초대",
    preview:"/images/clips/canvas.webp", caption:"일상 속 패션 콘텐츠의 예시인 캔버스백 사진",
    tips:[
      ["활동 소개", "“평소에 올리던 가방 리뷰처럼, 사진과 글로 참여하는 블로그 캠페인이 있어.”"],
      ["조건 안내", "“참여하려면 프로회원이어야 해. 가입비와 모집 조건을 먼저 확인해 봐. 신청 후에는 운영자가 참여자를 선발해.”"],
      ["링크 공유", "“이 링크에는 내 추천 코드가 들어 있어. 가입 전에 추천인과 수당 조건도 함께 살펴봐 줘.”"],
    ],
    check:"프로필이나 계정 정보를 대신 입력하지 마세요. 친구가 직접 가입하고 본인의 이메일로 인증해야 해요.",
    steps:[
      ["내 추천 코드 확인하기","프로회원으로 전환하면 대시보드에서 내 추천 코드와 링크를 확인할 수 있어요."],
      ["친구에게 초대 링크 전달하기","추천 링크를 통해 가입하면 내 추천 코드가 자동으로 입력됩니다. 가입 전에 추천인이 맞는지 확인하세요."],
      ["멘티 현황 확인하기","‘내 멘티 현황’에서 친구의 가입과 프로 전환 여부를 확인하세요. 수당 지급 대상이면 지갑에 지급 대기로 표시됩니다."],
    ],
    note:"직접 추천한 멘티가 가입비를 결제해야 수당이 한 번 발생해요. 운영자의 지급 처리 후 출금할 수 있습니다. 운영자 코드는 제외됩니다.",
  },
};

export async function RevenueGuide({slug}: {slug:Activity}) {
  const db = getDb();
  const user = await getCurrentUser();
  const {settings} = db;
  const guide = guides[slug];
  const { title, image, work } = activities[slug];
  const dashboard = work ? `/creator/campaigns?work=${work}` : slug === "referral" ? "/creator" : "/creator/shorts-commerce";
  const video = slug === "distribution" || slug === "ai-video";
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
        {Object.entries(activities).map(([key,item]) => <Link key={key} href={`/revenue/${key}`} aria-current={key === slug ? "page":undefined}>{item.title}</Link>)}
      </nav>
      <section className="intro">
        <div>
          <p className="kicker">{title}</p><h1>{guide.heading}</h1><p>{guide.description}</p>
          <div className="guide-actions">
            <Link className="clip-button primary" href={!user ? "/signup" : user.role === "creator" ? dashboard : roleHome(user.role)}>
              {user ? "대시보드에서 확인하기" : "크리에이터 가입하기"} <ArrowRight size={18}/>
            </Link>
            <a href="#example" className="text-link">예시 보기 <ChevronRight size={17}/></a>
          </div>
        </div>
        <div className="studio"><Image fill priority unoptimized alt="" src={image}/></div>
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
          {rows.length > 0 && <dl>{rows.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
          <p>{slug === "referral" && !payout ? "현재는 친구를 초대해도 추천 수당이 지급되지 않아요." : guide.note}</p>
          <p>{fee ? `프로회원 가입비는 1회 ${won(fee)}원이며 수익은 보장되지 않습니다.` : "현재 크리에이터 가입비는 없습니다."}</p>
          <Link className="text-link" href="/#membership">가입·결제 안내 <ChevronRight size={16}/></Link>
        </aside>
      </section>
      <section className="activity-example" id="example">
        <figure className={video ? "example-media with-video" : "example-media"}>
          {video ? <>
            <video controls playsInline muted preload="none" poster={`/images/clips/${guide.preview}.webp`}
              src={`/images/clips/${guide.preview}.mp4`} aria-label={guide.caption} />
            <figcaption>장면 예시 · 5초 · 무음</figcaption>
          </> : <Image fill unoptimized src={guide.preview} alt={guide.caption}/>}
        </figure>
        <div>
          <p className="kicker">{title} 예시</p>
          <h2>{guide.exampleTitle}</h2>
          <ul>{guide.tips.map(([label, tip]) => <li key={label}><b>{label}</b><p>{tip}</p></li>)}</ul>
          <p className="example-check"><CircleCheck size={20} aria-hidden/>{guide.check}</p>
        </div>
      </section>
      <div className="guide-next">
        <Link className="text-link" href="/#income">다른 활동 둘러보기 <ArrowUpRight size={18}/></Link>
        {work
          ? <Link className="clip-button primary" href={`/?work=${work}#campaigns`}>{title} 캠페인 보기 <ArrowRight size={17}/></Link>
          : <Link className="clip-button primary" href="/#membership">가입 조건 확인하기 <ArrowRight size={17}/></Link>}
      </div>
    </main>
    <footer className="clip-footer"><div className="wrap"><LegalFooter tone="light"/><p>© AdPickup. All rights reserved.</p></div></footer>
    <SupportWidget isAuthenticated={!!user} audience={user?.role === "advertiser" ? "agency" : user?.role === "creator" ? "creator" : undefined}/>
  </div>;
}
