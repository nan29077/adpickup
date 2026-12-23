"use client";

import { BrandLogo } from "@/components/brand-logo";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, ChevronDown, ChevronRight, ExternalLink, LogOut, Menu, Search, X } from "lucide-react";
import type { NavItem } from "@/lib/nav";
import { NavIcon } from "@/components/icons";
import { logoutAction } from "@/lib/actions/auth-actions";

export function ConsoleShell({ children, items, name, badges }: {
  children: React.ReactNode; items: NavItem[]; name: string; badges: Record<string,number>;
}) {
  const pathname = usePathname();
  const mobile = useRef<HTMLDialogElement>(null);
  const finder = useRef<HTMLDialogElement>(null);
  const [query,setQuery] = useState("");
  const active = items.filter(i => pathname === i.href || pathname.startsWith(i.href+"/")).at(-1) ?? items[0];
  const groups: { label:string; links:NavItem[] }[] = [];
  for (const item of items) {
    if (!groups.length || item.group) groups.push({label:item.group ?? "홈",links:[]});
    groups[groups.length-1].links.push(item);
  }
  const current = groups.find(g => g.links.includes(active))!;
  const [collapsed,setCollapsed] = useState<string[]>(["AI 스튜디오","쇼츠 커머스"].filter(g => g !== current.label));
  const results = groups.flatMap(group => group.links.map(link => ({...link,category:group.label})))
    .filter(i => (i.category+i.label).toLowerCase().replaceAll(" ","").includes(query.toLowerCase().replaceAll(" ","")));
  function search() {
    mobile.current?.close();
    setQuery("");
    finder.current?.showModal();
  }
  function openMenu() {
    mobile.current?.showModal();
    mobile.current?.querySelector("nav [aria-current=page]")?.scrollIntoView({ block:"nearest" });
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search();
      }
    }
    document.addEventListener("keydown",shortcut);
    return () => document.removeEventListener("keydown",shortcut);
  },[]);
  const sidebar = <>
    <div className="ops-brand">
      <Link href="/admin" onClick={()=>mobile.current?.close()} className="sc-site-logo sc-shell-logo"><BrandLogo /></Link>
      <span>Admin</span>
      <button onClick={()=>mobile.current?.close()} className="ops-mobile" aria-label="메뉴 닫기"><X size={19}/></button>
    </div>
    <nav aria-label="관리 메뉴">
      {groups.map(({label,links}) => {
        const open = !collapsed.includes(label);
        return <div className="ops-group" key={label}>
          {label !== "홈" && <button aria-expanded={open} onClick={()=>setCollapsed(open?[...collapsed,label]:collapsed.filter(g=>g!==label))}>
            {label}<ChevronDown size={14}/>
          </button>}
          {open && links.map(item => <Link key={item.href} href={item.href} prefetch={false}
            aria-current={item.href===active.href ? "page":undefined} onClick={()=>mobile.current?.close()}>
            <NavIcon name={item.icon} size={18}/>{item.label}
            {badges[item.href]>0 && <span>{badges[item.href]}</span>}
          </Link>)}
        </div>;
      })}
    </nav>
    <Link className="ops-drawer-home" href="/" onClick={()=>mobile.current?.close()}>
      <ExternalLink size={17}/>사이트 보기
    </Link>
    <form className="ops-user" action={logoutAction}>
      <strong>{name.slice(0,1)}</strong><div><b>{name}</b><small>최고관리자</small></div>
      <button aria-label="로그아웃" title="로그아웃"><LogOut size={17}/></button>
    </form>
  </>;
  return <div className="ops">
    <aside className="ops-rail">{sidebar}</aside>
    <dialog ref={mobile} className="ops-drawer" aria-label="운영센터 메뉴" onClick={e=>{if(e.target===e.currentTarget)mobile.current?.close()}}>
      <div className="ops-rail">{sidebar}</div>
    </dialog>
    <div className="ops-workspace">
      <header className="ops-top">
        <button className="ops-mobile" onClick={openMenu} aria-label="메뉴 열기" aria-haspopup="dialog"><Menu size={22}/></button>
        <Link href="/admin" className="sc-site-logo ops-mobile"><BrandLogo /></Link>
        <div className="ops-crumb"><Link href="/admin">운영센터</Link><ChevronRight size={14}/><b>{active.label}</b></div>
        <button className="ops-search" onClick={search} aria-label="메뉴 검색" aria-haspopup="dialog"><Search size={19}/><span>메뉴 검색</span><kbd>Ctrl K</kbd></button>
        <Link className="ops-home" href="/"><ExternalLink size={15}/>사이트 보기</Link>
        <Link className="ops-bell" href="/admin/notifications" aria-label="알림 센터"><Bell size={19}/>{badges["/admin/notifications"]>0 && <i/>}</Link>
      </header>
      <main className="ops-main" key={pathname}>
        {active.href !== "/admin" && <nav className="ops-tabs" aria-label={current.label}>
          {current.links.map(item => <Link href={item.href} key={item.href} prefetch={false}
            aria-current={active.href===item.href ? "page":undefined}><NavIcon name={item.icon} size={16}/>{item.label}</Link>)}
        </nav>}
        {children}
      </main>
    </div>
    <dialog className="ops-finder" ref={finder} aria-label="관리 메뉴 검색" onClick={e=>{if(e.target===e.currentTarget)finder.current?.close()}}>
      <section>
        <div><Search size={19}/><input placeholder="이동할 메뉴를 입력하세요" value={query} onChange={e=>setQuery(e.target.value)}
          aria-label="메뉴 이름" onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();finder.current?.querySelector("a")?.click();}}} />
          <button onClick={()=>finder.current?.close()} aria-label="검색 닫기"><X size={20}/></button>
        </div>
        <nav>{results.map(item => <Link key={item.href} href={item.href} prefetch={false}
          onClick={()=>{setCollapsed(g=>g.filter(x=>x!==item.category));finder.current?.close();}}>
          <NavIcon name={item.icon} size={18}/>{item.label}<small>{item.category}</small>
        </Link>)}{results.length===0 && <p>일치하는 메뉴가 없습니다.</p>}</nav>
      </section>
    </dialog>
  </div>;
}
