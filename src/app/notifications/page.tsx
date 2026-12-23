import { BrandLogo } from "@/components/brand-logo";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/date";
import { roleHome } from "@/lib/routes";
import { Button, EmptyState, PageHeader } from "@/components/ui";
import { markAllNotificationsReadAction, openNotificationAction } from "@/lib/actions/notification-actions";

export const dynamic = "force-dynamic";

export const metadata = { title: "알림", robots: { index: false, follow: false } };

export default async function NotificationsPage() {
  const user = await requireUser();
  const items = (getDb().notifications ?? [])
    .filter((item) => item.recipient_id === user.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const unreadCount = items.filter((item) => !item.read_at).length;
  const pending = user.status === "pending";
  const backHref = pending ? "/payment/activate" : roleHome(user.role);

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 pb-10 sm:px-6">
      <header className="mb-7 flex min-h-20 items-center justify-between gap-2 border-b border-[var(--line)]">
        <Link href="/" aria-label="애드픽업 홈" className="sc-site-logo text-[21px] sm:text-2xl"><BrandLogo /></Link>
        <Link href={backHref} className="flex min-h-11 items-center gap-1 text-sm font-semibold text-[var(--muted)] hover:text-brand-purple">
          <ArrowLeft size={16}/>{pending ? "가입비 결제" : user.role === "admin" ? "운영센터" : "대시보드"}
        </Link>
      </header>
      <PageHeader title="알림"
        description={unreadCount > 0 ? `읽지 않은 알림 ${unreadCount}개` : "읽지 않은 알림이 없습니다."}
        action={unreadCount > 0 && (
          <form action={markAllNotificationsReadAction}>
            <Button type="submit" variant="outline">모두 읽음</Button>
          </form>
        )}
      />
      {items.length === 0 ? (
        <EmptyState title="아직 도착한 알림이 없습니다" />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <form key={item.id} action={openNotificationAction}>
              <input type="hidden" name="id" value={item.id} />
              <button type="submit" className={`w-full rounded-2xl border p-4 text-left transition hover:border-[#b7a7ff] sm:p-5 ${item.read_at ? "border-[var(--line)] bg-white" : "border-[#d7ceff] bg-[#f2efff]"}`}>
                <span className="flex items-start justify-between gap-3">
                  <strong>{item.title}</strong>
                  {!item.read_at && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-purple" aria-label="읽지 않음" />}
                </span>
                <span className="mt-1.5 block text-sm leading-relaxed text-[#48485f]">{item.message}</span>
                <time dateTime={item.created_at} className="mt-2 block text-xs text-[var(--muted)]">{formatDate(item.created_at)}</time>
              </button>
            </form>
          ))}
        </div>
      )}
    </main>
  );
}
