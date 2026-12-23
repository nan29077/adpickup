"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpDown, BookOpen, ChevronDown, ChevronRight, Clapperboard, Instagram, LayoutGrid, Megaphone, X } from "lucide-react";
import type { CampaignCard } from "@/lib/public-campaigns";
import type { Role } from "@/lib/schema";
import { roleHome } from "@/lib/routes";

const channels = { blog: "블로그", youtube: "유튜브 쇼츠", instagram: "인스타그램 릴스", tiktok: "틱톡", facebook: "페이스북 릴스" };
const workFilters = [
  { value: "all", label: "전체", Icon: LayoutGrid },
  { value: "blog", label: "블로그 배포", Icon: BookOpen },
  { value: "instagram", label: "Instagram 배포", Icon: Instagram },
  { value: "video", label: "숏폼 제작", Icon: Clapperboard },
  { value: "short", label: "숏폼 배포", Icon: Megaphone },
];

function channelLabel(item: CampaignCard) {
  if (item.type === "instagram_post") return "Instagram 피드";
  if (item.type === "blog_post") return "블로그";
  return item.platforms.map(p => channels[p]).join(" · ") || "영상 제작 전용";
}

function Terms({ item }: { item: CampaignCard }) {
  return <div className="campaign-terms">
    {item.videoPay !== null && <span><Clapperboard size={15} /> 제작 <b>{item.videoPay.toLocaleString("ko-KR")}원</b></span>}
    {item.deployPay !== null && <span><Megaphone size={15} /> 배포 <b>{item.deployPay.toLocaleString("ko-KR")}원</b></span>}
  </div>;
}

export function CampaignGallery({ items, role, initialWork }: { items: CampaignCard[]; role: Role | null; initialWork?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState<CampaignCard | null>(null);
  useEffect(() => {
    if (active) dialog.current?.showModal();
  }, [active]);
  const [expanded, setExpanded] = useState(false);
  const [category, setCategory] = useState("전체");
  const [work, setWork] = useState(workFilters.find(filter => filter.value === initialWork)?.value ?? "all");
  const [order, setOrder] = useState("latest");
  const matching = items.filter(item => {
    if (work === "blog") return item.type === "blog_post";
    if (work === "instagram") return item.deployPay !== null && item.platforms.includes("instagram");
    if (work === "video") return item.videoPay !== null;
    if (work === "short") return item.deployPay !== null && !["blog_post","instagram_post"].includes(item.type);
    return true;
  });
  const filtered = matching.filter(item => category === "전체" || item.industry === category);
  if (order === "deadline") {
    filtered.sort((a, b) => Number(!!a.opensOn) - Number(!!b.opensOn)
      || (a.days ?? Number.MAX_SAFE_INTEGER) - (b.days ?? Number.MAX_SAFE_INTEGER));
  }
  const selected = expanded ? filtered : matching.slice(0,4);
  return <section id="campaigns" className="wrap campaigns">
    <div className="section-title">
      <h2>모집 중인 캠페인 <span className="campaign-count" aria-live="polite">{expanded ? filtered.length : matching.length}<span className="sr-only">건</span></span></h2>
      {matching.length > 4 && <button className="all-campaigns" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? "접기" : "전체보기"} {expanded ? <ChevronDown size={18} style={{ transform:"rotate(180deg)" }}/> : <ChevronRight size={18}/>}
      </button>}
    </div>
    <div className="work-filters" role="group" aria-label="캠페인 유형">
      {workFilters.map(({ value, label, Icon }) =>
        <button key={value} type="button" data-work={value} aria-pressed={value === work}
          onClick={() => { setWork(value); setCategory("전체"); setExpanded(false); setOrder("latest"); }}>
          <Icon size={17} aria-hidden />{label}
        </button>)}
    </div>
    {expanded && <div className="campaign-filter" role="group" aria-label="업종">
      {["전체",...new Set(matching.map(item => item.industry))].map(name => <button type="button" key={name} aria-pressed={category===name} onClick={() => setCategory(name)}>{name}</button>)}
      <label className="campaign-order">
        <ArrowUpDown size={15} aria-hidden />
        <select value={order} onChange={event => setOrder(event.target.value)} aria-label="캠페인 정렬">
          <option value="latest">최신순</option>
          <option value="deadline">마감 임박순</option>
        </select>
      </label>
    </div>}
    {selected.length === 0 && <div className="no-campaigns">
      <p>{items.length ? "선택한 유형은 현재 모집 중인 캠페인이 없어요." : "지금은 모집 중인 캠페인이 없어요."}</p>
      {items.length > 0 ? <button type="button" onClick={() => setWork("all")}>전체 캠페인 보기 →</button> : <Link href="#income">활동별 작업 예시 보기 →</Link>}
    </div>}
    <div className="campaign-grid">
      {selected.map(item => <button type="button" key={item.id} className="campaign-card" aria-haspopup="dialog" onClick={() => setActive(item)}>
        <div className="cover">
          <Image src={item.cover} alt="" fill unoptimized />
          <span className="deadline">{item.opensOn ? `${item.opensOn} 시작` : item.days === null ? "상시 모집" : item.days ? `D-${item.days}` : "오늘 마감"}</span>
        </div>
        <p className="brand-line">{item.brand} <span>·</span> {item.industry} <span>·</span> {channelLabel(item)}</p>
        <h3>{item.title}</h3>
        <Terms item={item}/>
      </button>)}
    </div>
    <dialog className="campaign-detail" ref={dialog} aria-labelledby="campaign-name" onClose={() => setActive(null)} onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <button type="button" aria-label="캠페인 닫기" onClick={() => dialog.current?.close()}><X size={20}/></button>
      {active && <article>
        <div className="cover"><Image src={active.cover} alt="" fill unoptimized/></div>
        <div className="detail-content">
          <p className="brand-line">{active.brand} · {active.industry}</p>
          <h2 id="campaign-name">{active.title}</h2>
          <p>{channelLabel(active)}</p>
          <Terms item={active}/>
          {active.opensOn && <p><b>{active.opensOn}부터 신청할 수 있어요.</b></p>}
          <p>승인된 작업 1건 기준입니다. 배포 보상은 채널별로 달라질 수 있어요. 참여 조건은 프로 크리에이터 계정에서 확인하세요.</p>
          {process.env.NODE_ENV === "development" && <small>로컬 미리보기용 캠페인입니다.</small>}
          <Link className="clip-button primary" href={!role ? `/login?campaign=${encodeURIComponent(active.id)}` : role === "creator" ? `/creator/campaigns/${active.id}` : roleHome(role)}>
            {!role ? "로그인하고 캠페인 참여하기" : role === "creator" ? "참여 조건 확인하기" : "내 대시보드"}
          </Link>
        </div>
      </article>}
    </dialog>
  </section>;
}
