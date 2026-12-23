import { BrandLogo } from "@/components/brand-logo";
import Link from "next/link";
import type { Database, Profile } from "@/lib/schema";
import { roleHome } from "@/lib/routes";
import { logoutAction } from "@/lib/actions/auth-actions";
import { PublicNav } from "@/components/marketing/public-nav";
import { NotificationBell } from "@/components/marketing/notification-bell";

export function SiteHeader({ user, db }: { user: Profile | null; db: Database }) {
  const dashboard = user ? roleHome(user.role) : null;
  const logout = dashboard ? <form action={logoutAction}><button type="submit">로그아웃</button></form> : null;
  const notices = user ? (db.notifications ?? []).filter(n => n.recipient_id === user.id).sort((a,b) => b.created_at.localeCompare(a.created_at)) : [];
  return <header className="clip-header">
      <div className="wrap">
        <Link className="sc-site-logo" href="/" aria-label="애드픽업 홈"><BrandLogo /></Link>
        <PublicNav mobileLogout={logout}/>
        <div className="header-account">
          {dashboard ? <>
            <NotificationBell authenticated initialUnreadCount={notices.filter(n => !n.read_at).length} initialItems={notices.slice(0,6)} />
            {logout}
            <Link href={dashboard} className="join">대시보드</Link>
          </> : <>
            <Link href="/login">로그인</Link>
            <Link href="/signup" className="join">회원가입</Link>
          </>}
        </div>
      </div>
    </header>;
}
