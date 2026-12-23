import { launchReadiness } from "@/lib/launch-readiness";
import Image from "next/image";
import Link from "next/link";
import { CalendarDays, ChevronRight, Users, Megaphone, Wallet, CreditCard, MessageSquare, ShieldCheck, ArrowUpRight, Settings, Clapperboard, Package } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatDateKo } from "@/lib/date";
import { isProMember } from "@/lib/membership";
import { adminStats, requestTodoCount } from "@/lib/queries";
import { formatKRW } from "@/lib/money";
import { CAMPAIGN_TYPE_LABELS, statusLabel } from "@/lib/labels";
import { SOCIAL_PLATFORM_LABELS } from "@/lib/schema";
import { isPastDeadline } from "@/lib/campaign-workflow";
import { activeAgencyOwner, isAgency } from "@/lib/agency";

const channels = [
  ["instagram","#7554f6"], ["youtube","#48b4f8"], ["tiktok","#ff9676"],
  ["blog","#30c69b"], ["facebook","#999cf2"],
] as const;

function PanelTitle({title,href,action="전체 보기"}:{title:string;href:string;action?:string}) {
  return <div className="ops-panel-title"><h2>{title}</h2><Link href={href}>{action}<ChevronRight size={15}/></Link></div>;
}

export default async function AdminDashboard() {
  await requireAdmin();
  const db = getDb();
  const stats = adminStats(db);
  const campaigns = [...db.ad_campaigns].sort((a,b)=>b.created_at.localeCompare(a.created_at));
  const members = db.profiles.filter(p=>p.role==="creator").sort((a,b)=>b.created_at.localeCompare(a.created_at));
  const pro = members.filter(m=>isProMember(db,m)).length;
  const relations = db.referral_relations.filter(r=>r.referral_type==="signup" && members.some(m=>m.id===r.referrer_id));
  const today = new Date();
  const active = campaigns.filter(c=>["recruiting","in_progress","published","submitted"].includes(c.status) && !isPastDeadline(c.end_date)).length;
  const payouts = db.payout_requests.filter(r=>r.status==="requested" || r.status==="approved");
  const pending = payouts.reduce((s,r)=>s+r.amount,0);
  const earnings = db.wallet_transactions.filter(t=>t.amount>0 && t.status!=="cancelled").reduce((s,t)=>s+t.amount,0);
  const tasks = [
    { title:"대행사 광고 승인", count:campaigns.filter(c=>c.status==="admin_review").length, href:"/admin/campaigns?tab=review", Icon:Megaphone },
    { title:"선발 및 작업물 검토", count:db.campaign_participations.filter(p=>p.status==="disputed" || (["applied","video_submitted","deploy_submitted"].includes(p.status) && !activeAgencyOwner(db, campaigns.find(c=>c.id===p.campaign_id)))).length, href:"/admin/campaigns?tab=review", Icon:Megaphone },
    { title:"제작 의뢰 선정 및 검수", count:requestTodoCount(db), href:"/admin/requests", Icon:Clapperboard },
    { title:"쇼츠 주문 발송", count:db.product_orders.filter(o=>o.status==="paid" || o.status==="preparing").length, href:"/admin/products/orders", Icon:Package },
    { title:"채널 인증 요청", count:db.social_accounts.filter(a=>a.verified_status==="pending").length, href:"/admin/members#channels", Icon:ShieldCheck },
    { title:"출금 신청 처리", count:payouts.length, href:"/admin/payouts", Icon:Wallet },
    { title:"답변 대기 문의", count:db.support_threads.filter(t=>t.status==="waiting").length+(db.guest_inquiries ?? []).filter(i=>i.status==="waiting").length, href:"/admin/inquiries", Icon:MessageSquare },
  ];
  const launchTodo = launchReadiness(db).filter(i=>i.state==="todo").length;
  const metrics = [
    {title:"전체 회원", value:stats.totalMembers+"명", text:`프로 ${pro}명 · 일반 ${members.length-pro}명 · 대행사 ${db.profiles.filter(isAgency).length}곳`, Icon:Users, href:"/admin/members"},
    {title:"진행 중인 캠페인",value:active+"건",text:`전체 ${campaigns.length}건 · 완료 ${campaigns.filter(c=>c.status==="completed").length}건`, Icon:Megaphone, href:"/admin/campaigns?tab=active"},
    {title:"누적 결제액",value:formatKRW(stats.totalPayments),text:`결제 완료 ${db.payments.filter(p=>p.status==="paid").length}건`,Icon:CreditCard,href:"/admin/payments"},
    {title:"출금 대기액",value:formatKRW(pending),text:`지급 대기 ${payouts.length}건`,Icon:Wallet,href:"/admin/payouts"},
  ];
  const segments = channels.map(([key,color])=>({key,color,count:campaigns.filter(c=>c.platforms.includes(key)).length})).sort((a,b)=>b.count-a.count);
  const total = segments.reduce((s,c)=>s+c.count,0);
  const chart = segments.map((s,i)=>({...s,
    start:segments.slice(0,i).reduce((sum,x)=>sum+x.count,0)*100/(total||1),
    share:s.count*100/(total||1),
  }));
  return <div className="ops-overview">
    <div className="ops-title">
      <h1>관리자 대시보드</h1>
      <time><CalendarDays size={16}/>{formatDateKo(today,{year:"numeric",month:"long",day:"numeric",weekday:"short"})}</time>
      <Link className="ops-add" href="/admin/campaigns/new">＋ 캠페인 등록</Link>
    </div>
    <div className="ops-metrics">
      {metrics.map(({title,value,text,Icon,href})=><Link href={href} key={title} className="ops-metric">
        <div><span><Icon size={18}/></span>{title}<ArrowUpRight size={16}/></div><strong>{value}</strong><small>{text}</small>
      </Link>)}
    </div>
    <div className="ops-columns">
      <section className="ops-panel">
        <PanelTitle title="채널별 캠페인" href="/admin/settings#distribution" action="단가 설정"/>
        <div className="ops-donut-row">
          <div className="ops-donut" aria-hidden>
            <svg viewBox="0 0 120 120" fill="none" strokeWidth="13">
              {!total && <circle cx="60" cy="60" r="51" stroke="#eeeefa"/>}
              {chart.map(s=>s.count>0 && <circle key={s.key} cx="60" cy="60" r="51" stroke={s.color} pathLength="100"
                strokeDasharray={Math.max(s.share*.85,s.share-0.65)+" 100"} strokeDashoffset={-s.start} transform="rotate(-90 60 60)"/>)}
            </svg>
            <div><b>{total}</b><span>채널 합계</span></div>
          </div>
          <ul>{chart.map(s=><li key={s.key}><i style={{background:s.color}}/>{SOCIAL_PLATFORM_LABELS[s.key]}<b>{s.count}건</b><span>{Math.round(s.share)}%</span></li>)}</ul>
        </div>
        <p className="ops-note">여러 채널에 등록된 캠페인은 채널마다 한 번씩 집계합니다.</p>
      </section>
      <section className="ops-panel">
        <div className="ops-panel-title"><h2>처리할 업무 <em>{tasks.reduce((n,t)=>n+t.count,0)}</em></h2></div>
        <div className="ops-tasks">
          {tasks.map(({title,href,count,Icon})=><Link key={title} href={href}>
            <span><Icon size={18}/></span>{title}<b className={count?"has-work":""}>{count}건</b><ChevronRight size={16}/>
          </Link>)}
        </div>
        {launchTodo > 0 && <p className="ops-note">오픈 전에 준비할 항목이 {launchTodo}개 남았습니다. <Link href="/admin/launch" className="font-bold text-brand-purple underline">확인하기</Link></p>}
      </section>
      <section className="ops-panel">
        <PanelTitle title="최근 등록 캠페인" href="/admin/campaigns?tab=all"/>
        <div className="ops-feed">
          {campaigns.slice(0,5).map(c=><Link key={c.id} href={"/admin/campaigns?tab=all&q="+encodeURIComponent(c.title)}>
            <Image src={c.cover_key ? "/images/clips/"+c.cover_key+".webp" : "/images/brand/adpickup-mark.svg"} width={42} height={42} unoptimized alt=""/>
            <div><b>{c.title}</b><small>{c.brand_name || "애드픽업"} · {CAMPAIGN_TYPE_LABELS[c.campaign_type]}</small></div>
            <span data-status={c.status}>{statusLabel(c.status)}</span>
          </Link>)}
          {!campaigns.length && <p>아직 등록된 캠페인이 없습니다.</p>}
        </div>
      </section>
      <section className="ops-panel">
        <PanelTitle title="최근 가입 회원" href="/admin/members"/>
        <div className="ops-feed">
          {members.slice(0,5).map(p=><Link key={p.id} href={"/admin/members/"+p.id}>
            <strong>{p.name.slice(0,1)}</strong><div><b>{p.name}</b><small>{isProMember(db,p)?"프로회원":"일반회원"}</small></div>
            <time>{formatDateKo(p.created_at,{month:"short",day:"numeric"})}</time>
          </Link>)}
          {!members.length && <p>아직 가입한 회원이 없습니다.</p>}
        </div>
      </section>
    </div>
    <section className="ops-panel">
      <PanelTitle title="멘토와 수익 현황" href="/admin/referrals" action="추천 관리"/>
      <dl className="ops-money">
        {[["멘토",new Set(relations.map(r=>r.referrer_id)).size+"명"],["연결된 멘티",relations.length+"명"],["회원 누적 적립",formatKRW(earnings)],["출금 가능 잔액",formatKRW(stats.pendingPayout)]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
    </section>
    <Link href="/admin/settings" className="ops-manage"><Settings size={15}/>운영 정책 및 단가 설정</Link>
  </div>;
}
