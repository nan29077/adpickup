"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { ChevronDown, ChevronRight, Clapperboard, Megaphone, X } from "lucide-react";
import type { CampaignCard } from "@/lib/public-campaigns";
import type { Role } from "@/lib/schema";
import { roleHome } from "@/lib/routes";

const channels = { youtube: "유튜브 쇼츠", instagram: "인스타그램 릴스", tiktok: "틱톡", facebook: "페이스북 릴스" };

function Terms({ item }: { item: CampaignCard }) {
  return <div className="campaign-terms">
    {item.videoPay !== null && <span><Clapperboard size={15} /> 제작 <b>{item.videoPay.toLocaleString("ko-KR")}원</b></span>}
    {item.deployPay !== null && <span><Megaphone size={15} /> 배포 <b>{item.deployPay.toLocaleString("ko-KR")}원</b></span>}
  </div>;
}

export function CampaignGallery({ items, role }: { items: CampaignCard[]; role: Role | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState<CampaignCard | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [category, setCategory] = useState("전체");
  const filtered = items.filter(item => category === "전체" || item.industry === category);
  const selected = expanded ? filtered : items.slice(0,4);
  return <section id="campaigns" className="wrap campaigns">
    <div className="section-title">
      <h2>지금 모집 중인 캠페인</h2>
      {items.length > 4 && <button className="all-campaigns" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? "접기" : "전체보기"} {expanded ? <ChevronDown size={18} style={{ transform:"rotate(180deg)" }}/> : <ChevronRight size={18}/>}
      </button>}
    </div>
    {expanded && <div className="campaign-filter">
      {["전체",...new Set(items.map(item => item.industry))].map(name => <button type="button" key={name} aria-pressed={category===name} onClick={() => setCategory(name)}>{name}</button>)}
    </div>}
    {items.length === 0 && <div className="no-campaigns">지금은 모집 중인 캠페인이 없어요. <Link href="#guide">참여 방법 미리 보기 →</Link></div>}
    <div className="campaign-grid">
      {selected.map(item => <button type="button" key={item.id} className="campaign-card" onClick={() => {
        setActive(item);
        dialog.current?.showModal();
      }}>
        <div className="cover">
          <Image src={item.cover} alt="" fill unoptimized />
          <span className="deadline">{item.days === null ? "상시 모집" : item.days ? `D-${item.days}` : "오늘 마감"}</span>
        </div>
        <p className="brand-line">{item.brand} <span>·</span> {item.industry}</p>
        <h3>{item.title}</h3>
        <Terms item={item}/>
      </button>)}
    </div>
    <dialog className="campaign-detail" ref={dialog} aria-labelledby="campaign-name" onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      {active && <article>
        <button type="button" aria-label="캠페인 닫기" onClick={() => dialog.current?.close()}><X size={20}/></button>
        <div className="cover"><Image src={active.cover} alt="" fill unoptimized/></div>
        <div className="detail-content">
          <p className="brand-line">{active.brand} · {active.industry}</p>
          <h2 id="campaign-name">{active.title}</h2>
          <p>{active.platforms.map(p => channels[p]).join(" · ") || "영상 제작 전용"}</p>
          <Terms item={active}/>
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
