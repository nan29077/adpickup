import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { SiteHowto } from "@/components/site/site-content";
import Image from "next/image";
import Link from "next/link";
import { Badge, Card, LinkButton, StatusBadge } from "@/components/ui";
import { formatKRW } from "@/lib/money";
import { payoutStatusLabel, CREATOR_WALLET_TX_TYPE_LABELS } from "@/lib/labels";
import { BANNER_IMAGE_SLOTS, getSiteImage } from "@/lib/site-images";
import { displayName, SOCIAL_PLATFORM_LABELS, SOCIAL_PLATFORM_COLORS } from "@/lib/schema";
import { isProMember, GENERAL_MEMBER_LABEL, PRO_MEMBER_LABEL } from "@/lib/membership";
import { ReferralCard } from "@/components/referral-card";
import { aiShortsAccess, aiShortsUsable } from "@/lib/ai/settings";
import { formatCredit, creditBalance } from "@/lib/credit";
import {
  ArrowRight, ArrowDownLeft, ArrowUpRight, BadgeCheck, BookOpen, CheckCircle2,
  ChevronRight, CirclePlay, Clock3, Globe, Instagram, Megaphone, Play, Sparkles, Wallet,
} from "lucide-react";

const shortcuts = [
  { work: "short", label: "숏폼 배포", Icon: Megaphone },
  { work: "blog", label: "블로그 배포", Icon: BookOpen },
  { work: "instagram", label: "Instagram 배포", Icon: Instagram },
  { work: "video", label: "영상 제작", Icon: CirclePlay },
];

export default async function CreatorDashboard() {
  const user = await requireRole("creator");
  const db = getDb();

  // 스위치가 켜져 있어도 대본 AI 모델이 준비되지 않았으면 대시보드 카드를 숨긴다
  const aiShortsOpen = aiShortsAccess(db, user).open && aiShortsUsable(db) && isProMember(db, user);
  const credit = creditBalance(db, user.id);
  const w = db.wallets.find((x) => x.user_id === user.id) ?? {
    pending_balance: 0, available_balance: 0, paid_balance: 0,
  };

  const jobs = db.campaign_participations.filter((p) => p.creator_id === user.id);
  const legacy = db.campaign_applications.filter((a) => a.creator_id === user.id && !jobs.some((p) => p.campaign_id === a.campaign_id));
  const myApplications = [...jobs, ...legacy];
  const mySocials     = db.social_accounts.filter((s) => s.creator_id === user.id);
  const myPayouts     = db.payout_requests.filter((r) => r.user_id === user.id)
    .sort((a, b) => b.requested_at.localeCompare(a.requested_at));

  // 최근 수익 거래 5건
  const recentTx = [...db.wallet_transactions]
    .filter((t) => t.user_id === user.id)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 5);

  // 캠페인 상태 분류
  const campaignStats = {
    applied:  myApplications.filter((a) => a.status === "applied").length,
    approved: myApplications.filter((a) => !["applied", "application_rejected", "cancelled", "rejected", "completed"].includes(a.status)).length,
  };

  const jobEarnings = db.wallet_transactions
    .filter((t) => t.user_id === user.id && t.type === "campaign_reward" && t.status !== "cancelled")
    .reduce((sum, t) => sum + t.amount, 0);

  // 추천인 제도
  const referredCount   = db.referral_relations.filter(
    (r) => r.referrer_id === user.id && r.referral_type === "signup"
  ).length;
  const referralEarnings = db.wallet_transactions
    .filter((t) => t.user_id === user.id && t.type === "signup_referral" && t.status !== "cancelled")
    .reduce((sum, t) => sum + t.amount, 0);

  // 회원 등급: 가입비 결제 전 일반회원 / 결제 후 프로회원
  const pro = isProMember(db, user);
  const signupFee = db.settings.fees.creator.signup_fee_amount;

  const now = new Date();
  function daysAgo(iso: string) {
    const diff = now.getTime() - new Date(iso).getTime();
    const days = Math.floor(diff / 86400000);
    if (days === 0) return "오늘";
    if (days === 1) return "어제";
    return `${days}일 전`;
  }

  // 출금 신청~지급 전 금액은 지급 가능 잔액에서 빠져 있으므로 따로 더해야 누적 수익이 줄어들지 않는다
  const payoutInProgress = myPayouts
    .filter((p) => p.status === "requested" || p.status === "approved")
    .reduce((sum, p) => sum + p.amount, 0);
  const totalEarnings = (w.available_balance ?? 0) + (w.pending_balance ?? 0) + (w.paid_balance ?? 0) + payoutInProgress;

  const stats = [
    { label: "지급 가능 수익", value: formatKRW(w.available_balance), Icon: Wallet, href: "/creator/wallet" },
    { label: "지급 대기 수익", value: formatKRW(w.pending_balance), Icon: Clock3, href: "/creator/wallet" },
    { label: "지급 완료", value: formatKRW(w.paid_balance), Icon: CheckCircle2, href: "/creator/wallet" },
    { label: "참여한 일거리", value: `${new Set(myApplications.map(a => a.campaign_id)).size}건`, Icon: Megaphone, href: "/creator/campaigns?tab=my" },
  ];

  return (
    <div className="creator-home">
      <section className="creator-intro">
        <div className="creator-grade">
          {pro ? <BadgeCheck size={17} /> : <Sparkles size={16} />}
          {pro ? PRO_MEMBER_LABEL : GENERAL_MEMBER_LABEL}
        </div>
        <h1>{displayName(user)}님, 반가워요!</h1>
        <div className="creator-total">누적 수익 <strong>{formatKRW(totalEarnings)}</strong></div>
        <div className="creator-actions">
          <LinkButton href="/creator/campaigns">캠페인 둘러보기 <ArrowRight size={16} /></LinkButton>
          <LinkButton href="/creator/wallet" variant="outline">수익 / 출금</LinkButton>
        </div>
        <div className="creator-reels" aria-hidden>
          <Sparkles size={27} fill="white" />
          {BANNER_IMAGE_SLOTS.map(slot => (
            <span key={slot.id}>
              <Image src={getSiteImage(slot, db.settings.site_image_selections).src} alt="" fill unoptimized priority />
              <Play size={16} fill="white" />
            </span>
          ))}
        </div>
      </section>

      {!pro && (
        <section className="creator-offer">
          <div>
            <h2>프로회원으로 전환하기</h2>
            <p>가입비 <b>{formatKRW(signupFee)}</b>을 한 번 결제하면 캠페인 참여와 출금, 영상 제작 의뢰, 쇼츠 커머스와 멘티 초대를 이용할 수 있어요. AI 숏츠 제작용 크레딧은 별도로 충전해요.</p>
          </div>
          <LinkButton href="/payment/activate">가입비 결제하기 <ArrowRight size={16} /></LinkButton>
        </section>
      )}

      <div className="creator-stats">
        {stats.map(({ label, value, Icon, href }) => (
          <Link key={label} href={href}>
            <span><Icon size={18} />{label}</span>
            <strong>{value}</strong>
          </Link>
        ))}
      </div>

      {aiShortsOpen && (
        <section className="creator-offer">
          <div>
            <h2>AI 숏츠 만들기</h2>
            <p>주제를 입력하면 대본부터 자막까지 AI가 만들어 줘요. 보유 크레딧 <b>{formatCredit(credit.available)}</b></p>
          </div>
          <div className="creator-actions">
            <LinkButton href="/creator/credit" variant="outline">크레딧 충전</LinkButton>
            <LinkButton href="/creator/ai-shorts">숏츠 만들기</LinkButton>
          </div>
        </section>
      )}

      <div className="creator-overview">
        <Card>
          <div className="creator-panel-title">
            <h2>일거리 현황</h2>
            <Link href="/creator/campaigns?tab=my">내 참여 캠페인 <ChevronRight size={16} /></Link>
          </div>
          <dl className="creator-work">
            <div><dt>선발 대기</dt><dd>{campaignStats.applied}건</dd></div>
            <div><dt>진행 중 · 검수 대기</dt><dd>{campaignStats.approved}건</dd></div>
            <div><dt>누적 제작·배포 수익</dt><dd>{formatKRW(jobEarnings)}</dd></div>
          </dl>
          <nav aria-label="일거리 찾기" className="creator-shortcuts">
            {shortcuts.map(({ work, label, Icon }) => (
              <Link key={work} href={`/creator/campaigns?work=${work}`}>
                <Icon size={19} />{label}
              </Link>
            ))}
          </nav>
        </Card>

        <Card>
          <div className="creator-panel-title">
            <h2>최근 수익 내역</h2>
            <Link href="/creator/wallet">전체 보기 <ChevronRight size={16} /></Link>
          </div>
          {recentTx.length > 0 ? (
            <ul className="creator-list">
              {recentTx.map((t) => (
                <li key={t.id}>
                  <span className={`creator-symbol ${t.amount >= 0 ? "" : "debit"}`}>
                    {t.amount >= 0 ? <ArrowDownLeft size={19} /> : <ArrowUpRight size={19} />}
                  </span>
                  <div>{CREATOR_WALLET_TX_TYPE_LABELS[t.type] ?? t.type}<small>{daysAgo(t.created_at)}</small></div>
                  <strong className={t.amount >= 0 ? "text-brand-purple" : ""}>
                    {t.amount >= 0 ? "+" : ""}{formatKRW(t.amount)}
                  </strong>
                </li>
              ))}
            </ul>
          ) : (
            <div className="creator-empty">
              <Wallet size={26} />
              <p>아직 수익 내역이 없어요.</p>
            </div>
          )}
        </Card>

        <Card>
          <div className="creator-panel-title">
            <h2>연동 SNS 채널</h2>
            <Link href="/creator/social">채널 관리 <ChevronRight size={16} /></Link>
          </div>
          {mySocials.length > 0 ? (
            <ul className="creator-list">
              {mySocials.map((s) => (
                <li key={s.id}>
                  <span className="rounded-lg px-2 py-1 text-xs font-bold" style={{
                    color: SOCIAL_PLATFORM_COLORS[s.platform]?.color,
                    background: SOCIAL_PLATFORM_COLORS[s.platform]?.bg,
                  }}>{SOCIAL_PLATFORM_LABELS[s.platform] ?? s.platform}</span>
                  <div><p className="truncate">{s.account_name}</p>
                    <small>팔로워 {s.follower_count.toLocaleString("ko-KR")}명</small>
                  </div>
                  <StatusBadge status={s.verified_status} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="creator-empty">
              <Globe size={26} />
              <p>등록된 SNS 채널이 없어요.</p>
              <LinkButton href="/creator/social" size="sm">채널 등록하기</LinkButton>
            </div>
          )}
        </Card>

        {pro && (
          <ReferralCard
            referralCode={user.referral_code}
            referredCount={referredCount}
            referralEarnings={referralEarnings}
          />
        )}
      </div>

      {myPayouts.length > 0 && (
        <Card>
          <div className="creator-panel-title">
            <h2>출금 신청 내역</h2>
            <Link href="/creator/wallet">전체 보기 <ChevronRight size={16} /></Link>
          </div>
          <ul className="creator-list">
            {myPayouts.slice(0, 3).map((p) => (
              <li key={p.id}>
                <div>{p.bank_name} · {p.account_holder}<small>{daysAgo(p.requested_at)}</small></div>
                <strong>{formatKRW(p.amount)}</strong>
                <Badge tone={payoutStatusLabel(p.status).tone}>{payoutStatusLabel(p.status).label}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <SiteHowto blocks={db.settings.site_howto_blocks} role="creator" />
    </div>
  );
}
