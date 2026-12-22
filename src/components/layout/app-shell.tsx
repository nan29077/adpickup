"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useMemo } from "react";
import { cn } from "@/lib/cn";
import type { NavItem } from "@/lib/nav";
import { logoutAction } from "@/lib/actions/auth-actions";
import { NavIcon, IconHome, IconMenu, IconX, IconLogOut } from "@/components/icons";
import { SupportWidget } from "@/components/support/support-widget";

export function AppShell({
  nav,
  userName,
  roleLabel,
  avatarUrl,
  sidebarSide = "left",
  showSupport = true,
  children,
}: {
  nav: NavItem[];
  userName: string;
  roleLabel: string;
  avatarUrl?: string | null;
  sidebarSide?: "left" | "right";
  /** 문의하기 위젯 표시 여부 (관리자는 문의를 받는 쪽이므로 숨김) */
  showSupport?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;

    const scrollY = window.scrollY;
    const previousBodyPosition = document.body.style.position;
    const previousBodyTop = document.body.style.top;
    const previousBodyWidth = document.body.style.width;
    const previousBodyOverflow = document.body.style.overflow;
    const previousOverscrollBehavior = document.documentElement.style.overscrollBehavior;

    // Esc 로 메뉴 닫기
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);

    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.width = "100%";
    document.body.style.overflow = "hidden";
    document.documentElement.style.overscrollBehavior = "none";

    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.position = previousBodyPosition;
      document.body.style.top = previousBodyTop;
      document.body.style.width = previousBodyWidth;
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overscrollBehavior = previousOverscrollBehavior;
      window.scrollTo(0, scrollY);
    };
  }, [open]);

  // 현재 경로에 가장 길게(정확히) 매칭되는 nav 항목 하나만 활성화한다.
  // (예: /admin/products/orders 진입 시 /admin/products 가 함께 활성화되던 버그 수정)
  const activeHref = useMemo(() => {
    let best = "";
    for (const item of nav) {
      if (pathname === item.href) return item.href; // 정확 매칭 최우선
      if (pathname.startsWith(item.href + "/") && item.href.length > best.length) {
        best = item.href;
      }
    }
    return best;
  }, [nav, pathname]);

  const isActive = (href: string) => href !== "" && href === activeHref;

  const Logo = (
    <Link href="/" className="sc-site-logo sc-shell-logo">
      SellerClip
    </Link>
  );

  const renderSidebarNav = () => {
    let lastGroup: string | undefined = undefined;

    return (
      <nav className="space-y-0.5">
        {nav.map((item) => {
          const active = isActive(item.href);
          const showGroupHeader = item.group && item.group !== lastGroup;
          if (showGroupHeader) lastGroup = item.group;

          return (
            <div key={item.href}>
              {showGroupHeader && (
                <div className="mt-4 mb-1 px-3 text-[10px] font-bold uppercase tracking-widest text-gray-400">
                  {item.group}
                </div>
              )}
              <Link
                href={item.href}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition",
                  active
                    ? "bg-brand-purple text-white shadow-sm"
                    : "text-gray-600 hover:bg-violet-50"
                )}
              >
                <NavIcon
                  name={item.icon}
                  size={16}
                  className={active ? "text-white" : "text-violet-500"}
                />
                {item.label}
              </Link>
            </div>
          );
        })}
      </nav>
    );
  };

  return (
    <div className={`sc-app-shell sc-app-shell-${sidebarSide} min-h-screen bg-[#f7f8fc]`}>
      {/* 데스크탑 사이드바 */}
      <aside className={cn(
        "fixed bottom-0 top-0 z-30 hidden w-64 flex-col bg-white p-4 lg:flex",
        sidebarSide === "left" ? "left-0 border-r border-gray-100 shadow-[12px_0_30px_rgba(36,30,80,.035)]" : "right-0 border-l border-gray-100 shadow-[-12px_0_30px_rgba(36,30,80,.035)]"
      )}>
        <div className="px-2 py-2">{Logo}</div>
        <div className="mt-4 flex-1 overflow-y-auto">
          {renderSidebarNav()}
        </div>
        <div className="mt-4 border-t border-gray-100 pt-4">
          <div className="flex items-center gap-2 px-2">
            {avatarUrl ? <img src={avatarUrl} alt={`${userName} 프로필 캐릭터`} className="h-11 w-11 rounded-full border-2 border-violet-300 bg-violet-50 object-cover shadow-sm" /> : <span className="grid h-11 w-11 place-items-center rounded-full bg-violet-100 text-xs">✦</span>}
            <div><div className="text-sm font-semibold text-gray-800">{userName}</div><div className="text-xs text-gray-400">{roleLabel}</div></div>
          </div>
          {sidebarSide === "left" && (
            <Link href="/" className="sc-sidebar-home">
              <IconHome size={16} />
              메인으로
            </Link>
          )}
          <form action={logoutAction} className="mt-2">
            <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-gray-500 hover:bg-gray-100">
              <IconLogOut size={14} className="text-gray-400" />
              로그아웃
            </button>
          </form>
        </div>
      </aside>

      {/* 모바일 상단바 */}
      <div className={cn("flex min-h-screen flex-col", sidebarSide === "left" ? "lg:pl-64" : "lg:pr-64")}>
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-gray-100 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
          {Logo}
          <button
            onClick={() => setOpen(true)}
            className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"
            aria-label="메뉴 열기"
          >
            <IconMenu size={20} />
          </button>
        </header>

        {/* 모바일 드로어 */}
        {open && (
          <div className="fixed inset-0 z-[100] overflow-hidden overscroll-none lg:hidden" role="dialog" aria-modal="true" aria-label="메뉴">
            <div className="absolute inset-0 bg-black/30" onClick={() => setOpen(false)} />
            <div className={cn(
              "sc-mobile-sidebar-panel absolute inset-y-0 flex h-[100dvh] w-72 flex-col overflow-hidden overscroll-contain bg-white p-4 shadow-xl animate-fade-in",
              sidebarSide === "left" ? "left-0" : "right-0"
            )}>
              <div className="flex shrink-0 items-center justify-between">
                {Logo}
                <button onClick={() => setOpen(false)} aria-label="메뉴 닫기" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100">
                  <IconX size={20} />
                </button>
              </div>
              <div className="mt-4 min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]">
                {renderSidebarNav()}
              </div>
              <div className="sc-mobile-sidebar-footer mt-3 shrink-0 border-t border-violet-100 bg-white pt-3">
                <div className="flex items-center gap-3 rounded-xl bg-violet-50 px-3 py-2.5">
                  {avatarUrl ? (
                    <img src={avatarUrl} alt={`${userName} 프로필 캐릭터`} className="h-12 w-12 shrink-0 rounded-full border-2 border-violet-300 bg-white object-cover shadow-sm" />
                  ) : (
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 border-violet-300 bg-violet-100 text-lg">✦</span>
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-gray-800">{userName}</div>
                    <div className="truncate text-xs text-gray-500">{roleLabel}</div>
                  </div>
                </div>
                <Link href="/" onClick={() => setOpen(false)} className="sc-sidebar-home">
                  <IconHome size={16} />
                  메인으로
                </Link>
                <form action={logoutAction} className="mt-2">
                  <button className="flex w-full items-center gap-2 rounded-xl border border-gray-200 px-3 py-2.5 text-left text-sm font-semibold text-gray-600 hover:bg-gray-100">
                    <IconLogOut size={16} className="text-gray-500" />
                    로그아웃
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* 메인 콘텐츠 */}
        <main className={`flex-1 overflow-y-auto p-4 lg:p-7 ${showSupport ? "pb-24 lg:pb-24" : "pb-6"}`}>{children}</main>

        {showSupport && <SupportWidget isAuthenticated />}
      </div>
    </div>
  );
}
