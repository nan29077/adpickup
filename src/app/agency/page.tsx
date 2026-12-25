import Link from "next/link";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, ChevronRight, ClipboardList, Clock3, Megaphone, CircleDollarSign } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { Card, LinkButton, StatusBadge } from "@/components/ui";
import { formatPoint } from "@/lib/money";
import { displayName } from "@/lib/schema";
import { pointBalance } from "@/lib/agency";
import { campaignProgress, isCampaignActive } from "@/lib/campaign-workflow";
import { CAMPAIGN_TYPE_LABELS, POINT_TX_TYPE_LABELS } from "@/lib/labels";
import { reviewDays } from "@/lib/deadlines";
import { formatDate } from "@/lib/date";

export default async function AgencyDashboard() {
  const user = await requireRole("advertiser");
  const db = getDb();
  const balance = pointBalance(db, user.id);
  const ads = db.ad_campaigns.filter((c) => c.advertiser_id === user.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const active = ads.filter(isCampaignActive);
  const waiting = ads.filter((c) => c.status === "admin_review").length;
  const toReview = active.reduce((n, c) => n + campaignProgress(db, c).pendingReview +
    (db.campaign_participations ?? []).filter((p) => p.campaign_id === c.id && p.status === "applied").length, 0);
  const ledger = db.point_transactions.filter((t) => t.advertiser_id === user.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
  // 광고에 묶여 있거나 이미 집행한 포인트 = 차감 합계 - 환불 합계
  const spent = Math.max(0, -ledger.filter((t) => t.type === "spend" || t.type === "refund").reduce((s, t) => s + t.amount, 0));
  const stats = [
    { label: "진행 중인 광고", value: `${active.length}건`, Icon: Megaphone, href: "/agency/campaigns" },
    { label: "승인 대기", value: `${waiting}건`, Icon: Clock3, href: "/agency/campaigns" },
    { label: "선발·검수할 작업", value: `${toReview}건`, Icon: ClipboardList, href: "/agency/campaigns" },
    { label: "광고에 쓴 포인트", value: formatPoint(spent), Icon: CircleDollarSign, href: "/agency/points" },
  ];
  return (
    <div className="creator-home">
      <section className="agency-intro">
        <div>
          <div className="creator-grade"><Megaphone size={16} />대행사</div>
          <h1>{displayName(user)}님, 반가워요!</h1>
          <p>포인트를 충전하고 광고를 등록하면 회원들이 광고를 골라 수행합니다.</p>
        </div>
        <div className="agency-balance">
          <span>보유 포인트</span>
          <strong>{formatPoint(balance)}</strong>
          <div className="creator-actions">
            <LinkButton href="/agency/points" variant="outline">충전하기</LinkButton>
            <LinkButton href="/agency/campaigns/new">광고 등록 <ArrowRight size={16} /></LinkButton>
          </div>
        </div>
      </section>

      {!user.business_number && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span><b>사업자 정보를 등록해 주세요.</b> 정산 확인과 세금계산서 발행에 필요합니다.</span>
          <LinkButton href="/agency/settings#business" size="sm" variant="outline">등록하기</LinkButton>
        </div>
      )}

      <div className="creator-stats">
        {stats.map(({ label, value, Icon, href }) => (
          <Link key={label} href={href}>
            <span><Icon size={18} />{label}</span>
            <strong>{value}</strong>
          </Link>
        ))}
      </div>

      <Card>
        <div className="creator-panel-title"><h2>이용 순서</h2></div>
        <ol className="agency-steps">
          <li><b>포인트 충전</b>가상계좌와 상품권 충전 과정을 체험해 보세요. 1P는 1원입니다.</li>
          <li><b>광고 등록</b>등록할 때 광고 금액만큼 포인트가 차감됩니다.</li>
          <li><b>회원 선발과 검수</b>승인된 광고에 회원이 신청하면 선발하고, 제출된 결과물을 {reviewDays(db.settings)}일 안에 검수합니다.</li>
          <li><b>정산</b>제출과 검수가 끝나면 완료되지 않은 분량의 포인트를 돌려받습니다.</li>
        </ol>
      </Card>

      <div className="creator-overview">
        <Card>
          <div className="creator-panel-title">
            <h2>최근 광고</h2>
            <Link href="/agency/campaigns">전체 보기 <ChevronRight size={16} /></Link>
          </div>
          {ads.length > 0 ? (
            <ul className="creator-list">
              {ads.slice(0, 5).map((c) => (
                <li key={c.id}>
                  <div>
                    <Link href={`/agency/campaigns/${c.id}`} className="hover:text-brand-purple">{c.title}</Link>
                    <small>{CAMPAIGN_TYPE_LABELS[c.campaign_type]} · {formatDate(c.created_at)}</small>
                  </div>
                  <StatusBadge status={c.status} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="creator-empty">
              <Megaphone size={26} />
              <p>아직 등록한 광고가 없어요.</p>
              <LinkButton href="/agency/campaigns/new" size="sm">첫 광고 등록하기</LinkButton>
            </div>
          )}
        </Card>
        <Card>
          <div className="creator-panel-title">
            <h2>최근 포인트 내역</h2>
            <Link href="/agency/points">전체 보기 <ChevronRight size={16} /></Link>
          </div>
          {ledger.length > 0 ? (
            <ul className="creator-list">
              {ledger.slice(0, 5).map((t) => (
                <li key={t.id}>
                  <span className={`creator-symbol ${t.amount >= 0 ? "" : "debit"}`}>
                    {t.amount >= 0 ? <ArrowDownLeft size={19} /> : <ArrowUpRight size={19} />}
                  </span>
                  <div>{POINT_TX_TYPE_LABELS[t.type] ?? t.type}<small>{t.memo ?? formatDate(t.created_at)}</small></div>
                  <strong className={t.amount >= 0 ? "text-brand-purple" : ""}>{t.amount >= 0 ? "+" : ""}{formatPoint(t.amount)}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <div className="creator-empty">
              <CircleDollarSign size={26} />
              <p>아직 포인트 내역이 없어요.</p>
              <LinkButton href="/agency/points" size="sm">포인트 충전하기</LinkButton>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
