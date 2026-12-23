"use client";

import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

export function PublicNav({ mobileLogout }: { mobileLogout: ReactNode }) {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: Event) => {
      if (!menu.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    const desktop = window.matchMedia("(min-width: 1051px)");
    const close = () => setOpen(false);
    desktop.addEventListener("change", close);
    document.addEventListener("keydown", closeEscape);
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      desktop.removeEventListener("change", close);
      document.removeEventListener("keydown", closeEscape);
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, [open]);
  return <div className="public-menu" ref={menu}>
    <button ref={toggle} className="menu-toggle" type="button" aria-label={open ? "메뉴 닫기" : "메뉴 열기"} aria-expanded={open} aria-controls="site-menu" onClick={() => setOpen(!open)}>
      {open ? <X /> : <Menu />}
    </button>
    <nav aria-label="주 메뉴" id="site-menu" className={open ? "shown" : ""} onClick={() => setOpen(false)}>
      <Link href="/#campaigns">캠페인 찾기</Link>
      <Link href="/#showcase">작업 예시</Link>
      <Link href="/#income">수익 구조</Link>
      <Link href="/#guide">이용 방법</Link>
      <Link href="/#membership">가입·결제</Link>
      <Link href="/revenue/referral">멘토와 멘티 <ArrowUpRight size={15} strokeWidth={2.4}/></Link>
      <Link href="/#faq">자주 묻는 질문</Link>
      {mobileLogout}
    </nav>
  </div>;
}
