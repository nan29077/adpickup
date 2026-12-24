"use client";

import { BrandLogo } from "@/components/brand-logo";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Bell, ChevronRight, ExternalLink, LogOut, Menu, X } from "lucide-react";
import type { NavItem } from "@/lib/nav";
import { logoutAction } from "@/lib/actions/auth-actions";
import { NavIcon } from "@/components/icons";
import { SupportWidget } from "@/components/support/support-widget";
import "./app-shell.css";

const areas = {
  creator: {
    home: "/creator",
    label: "크리에이터",
    shortcuts: [
      { href: "/creator", label: "대시보드" },
      { href: "/creator/campaigns", label: "캠페인" },
      { href: "/creator/wallet", label: "수익" },
    ],
  },
  agency: {
    home: "/agency",
    label: "대행사",
    shortcuts: [
      { href: "/agency", label: "대시보드" },
      { href: "/agency/campaigns", label: "내 광고" },
      { href: "/agency/points", label: "포인트" },
    ],
  },
};

export function AppShell({
  area = "creator",
  nav,
  activeHref,
  userName,
  roleLabel,
  avatarUrl,
  unreadCount = 0,
  sidebarSide = "left",
  showSupport = true,
  children,
}: {
  area?: keyof typeof areas;
  nav: NavItem[];
  /** 메뉴에 없는 주소에서 현재 위치로 표시할 메뉴 */
  activeHref?: string;
  userName: string;
  roleLabel: string;
  avatarUrl?: string | null;
  unreadCount?: number;
  sidebarSide?: "left" | "right";
  showSupport?: boolean;
  children: React.ReactNode;
}) {
  const { home, label: areaLabel, shortcuts } = areas[area];
  const pathname = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);
  const location = activeHref ?? pathname;
  const active = nav.filter(item => location === item.href || location.startsWith(item.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const moreActive = !shortcuts.some(link => link.href === active?.href);

  function openMenu() {
    drawer.current?.showModal();
    drawer.current?.querySelector("nav [aria-current=page]")?.scrollIntoView({ block: "nearest" });
  }
  function closeMenu() { drawer.current?.close(); }

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    desktop.addEventListener("change", closeMenu);
    return () => desktop.removeEventListener("change", closeMenu);
  }, []);

  const logo = <Link href="/" aria-label="애드픽업 홈" onClick={closeMenu} className="sc-site-logo sc-shell-logo"><BrandLogo /></Link>;
  const rail = <>
    <div className="sc-rail-brand">
      {logo}
      <button type="button" className="sc-mobile" aria-label="메뉴 닫기" onClick={closeMenu}><X size={21}/></button>
    </div>
    <nav aria-label={areaLabel + " 메뉴"}>
      {nav.map(item => <div key={item.href}>
        {item.group && <div className="sc-group">{item.group}</div>}
        <Link href={item.href} prefetch={false} onClick={closeMenu}
          aria-current={active?.href === item.href ? "page" : undefined}>
          <NavIcon name={item.icon} size={18}/>
          {item.label}
          {item.href === home + "/notifications" && unreadCount > 0 &&
            <span className="sc-unread">{unreadCount > 99 ? "99+" : unreadCount}</span>}
        </Link>
      </div>)}
    </nav>
    <Link className="sc-rail-home" href="/" onClick={closeMenu}><ExternalLink size={16}/>사이트 보기</Link>
    <div className="sc-account">
      <Link href={home + "/settings"} onClick={closeMenu} aria-label={userName + " 계정 설정"}>
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarUrl} alt="" width={38} height={38}/>
        ) : <strong aria-hidden>{Array.from(userName)[0]}</strong>}
        <span><b>{userName}</b><small>{roleLabel}</small></span>
      </Link>
      <form action={logoutAction}>
        <button aria-label="로그아웃" title="로그아웃"><LogOut size={18}/></button>
      </form>
    </div>
  </>;

  return <div className={`sc-app-shell sc-app-shell-${sidebarSide}`}>
    <aside className="sc-rail">{rail}</aside>
    <dialog className="sc-drawer" ref={drawer} aria-label={areaLabel + " 전체 메뉴"}
      onClick={e => { if (e.target === e.currentTarget) closeMenu(); }}>
      <div className="sc-rail">{rail}</div>
    </dialog>
    <div className="sc-workspace">
      <header className="sc-app-top">
        <button type="button" className="sc-mobile" aria-label="메뉴 열기" aria-haspopup="dialog" onClick={openMenu}>
          <Menu size={23}/>
        </button>
        {logo}
        <div className="sc-crumb"><Link href={home}>{areaLabel}</Link><ChevronRight size={15}/><b>{active?.label}</b></div>
        <Link className="sc-view-site" href="/"><ExternalLink size={16}/>사이트 보기</Link>
        <Link className="sc-bell" href={home + "/notifications"} aria-label={unreadCount ? `미확인 알림 ${unreadCount}개` : "알림"}>
          <Bell size={21}/>{unreadCount > 0 && <i/>}
        </Link>
      </header>
      <main className="sc-main">{children}</main>
    </div>
    <nav className="sc-dock" aria-label="빠른 메뉴">
      {shortcuts.map(({href, label}) => {
        const item = nav.find(link => link.href === href);
        return item && <Link key={href} href={href} aria-current={active?.href === href ? "page" : undefined}>
          <NavIcon name={item.icon} size={21}/>{label}
        </Link>;
      })}
      {showSupport && <SupportWidget isAuthenticated audience={area}/>}
      <button type="button" aria-haspopup="dialog" onClick={openMenu} className={moreActive ? "is-current" : undefined}>
        <Menu size={21}/>전체
      </button>
    </nav>
  </div>;
}
