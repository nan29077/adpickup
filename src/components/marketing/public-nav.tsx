"use client";

import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { useState } from "react";

export function PublicNav() {
  const [open, setOpen] = useState(false);
  return <div className="public-menu" onKeyDown={e => { if (e.key === "Escape") setOpen(false); }}>
    <button className="menu-toggle" type="button" aria-label={open ? "메뉴 닫기" : "메뉴 열기"} aria-expanded={open} aria-controls="site-menu" onClick={() => setOpen(!open)}>
      {open ? <X /> : <Menu />}
    </button>
    <nav aria-label="주 메뉴" id="site-menu" className={open ? "shown" : ""} onClick={() => setOpen(false)}>
      <Link href="/#campaigns">일거리 찾기</Link>
      <Link href="/#income">수익 구조</Link>
      <Link href="/#guide">이용 방법</Link>
      <Link href="/revenue/referral">멘토와 멘티 <ArrowUpRight size={15} strokeWidth={2.4}/></Link>
      <Link href="/#faq">자주 묻는 질문</Link>
    </nav>
  </div>;
}
