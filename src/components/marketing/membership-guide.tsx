import Link from "next/link";
import { ArrowRight, ArrowUpRight, BadgeCheck, Sparkles, UserRound } from "lucide-react";
import { CREDIT_WON } from "@/lib/credit";
import { isProMember } from "@/lib/membership";
import { creatorSignupFee, won } from "@/lib/marketing";
import { paymentProviderReady } from "@/lib/payment/provider";
import type { Database, Profile } from "@/lib/schema";

export function MembershipGuide({ db, user }: { db: Database; user: Profile | null }) {
  const fee = creatorSignupFee(db.settings);
  const creator = user?.role === "creator";
  const pro = creator && isProMember(db, user);
  const cta = !user ? ["회원가입하기", "/signup"]
    : creator ? pro ? ["캠페인 찾아보기", "/creator/campaigns"] : ["가입비 결제하기", "/creator/upgrade"]
    : user.role === "advertiser" ? ["대행사 포인트 관리", "/agency/points"]
    : ["결제 관리", "/admin/payments"];

  return <section className="membership" id="membership">
    <div className="wrap">
      <div className="membership-heading">
        <p className="kicker">가입·결제 안내</p>
        <h2>{fee ? "프로회원으로 전환할 때\n한 번만 결제해요" : "지금은 가입비 없이\n프로회원으로 시작해요"}</h2>
        <p>{fee
          ? "일반회원으로 가입한 뒤 프로 업그레이드 메뉴에서 결제 방법을 확인하세요."
          : "추천 코드로 가입하고 내 채널에 맞는 캠페인을 골라보세요."}</p>
        <Link className="clip-button primary" href={cta[1]}>{cta[0]} <ArrowRight size={18}/></Link>
        {fee > 0 && <small>{paymentProviderReady()
          ? "미리보기에서는 결제 금액이 청구되지 않아요. 실제 송금이나 상품권 번호 입력은 하지 마세요."
          : "가상계좌나 상품권을 선택하고 주문서를 저장할 수 있어요. 주문서 저장 시 비용이 청구되지 않습니다."}</small>}
      </div>
      <div className="membership-options">
        {fee > 0 && <div>
          <UserRound aria-hidden />
          <div><h3>일반회원 <span>무료</span></h3>
            <p>이메일을 인증하고 추천 코드를 입력해 가입하세요. 대시보드를 둘러보고 SNS 채널을 등록할 수 있어요.</p>
          </div>
        </div>}
        <div>
          <BadgeCheck aria-hidden />
          <div><h3>프로회원 <span>{fee ? `가입비 ${won(fee)}원` : "가입비 없음"}</span></h3>
            <p>{fee > 0 && <>일반회원 메뉴에서 <b>프로 업그레이드 결제</b>를 선택하세요. </>}프로회원은 캠페인 참여와 출금, 쇼츠 커머스, 멘티 초대를 이용할 수 있어요. 수익은 보장되지 않아요.</p>
            {fee > 0 && <Link href="/refund">환불 정책 보기 <ArrowUpRight size={15}/></Link>}
          </div>
        </div>
        <div>
          <Sparkles aria-hidden />
          <div><h3>AI 숏츠 크레딧 <span>선택 사항</span></h3>
            <p>AI 제작 기능이 열린 프로회원만 별도로 충전할 수 있어요. 1크레딧은 {CREDIT_WON}원이고 캠페인 참여에는 필요하지 않아요.</p>
            {creator && <Link href="/creator/credit">크레딧 충전·내역 <ArrowUpRight size={15}/></Link>}
          </div>
        </div>
      </div>
    </div>
  </section>;
}
