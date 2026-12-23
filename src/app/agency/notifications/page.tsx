import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/date";
import { Button, Card, EmptyState, PageHeader } from "@/components/ui";
import { markAllNotificationsReadAction, markNotificationReadAction } from "@/lib/actions/notification-actions";

export const dynamic = "force-dynamic";

export default async function AgencyNotificationsPage() {
  const user = await requireRole("advertiser");
  const notifications = (getDb().notifications ?? [])
    .filter((item) => item.recipient_id === user.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return <div className="space-y-5">
    <PageHeader title="알림" description="광고 승인과 반려, 회원 신청과 작업물 제출, 메시지를 확인합니다." />
    {notifications.some((item) => !item.read_at) && <form action={markAllNotificationsReadAction}><Button variant="outline">모두 읽음</Button></form>}
    {notifications.length === 0 ? <EmptyState title="알림이 없습니다" /> : <div className="space-y-3">{notifications.map((item) =>
      <Card key={item.id} className={!item.read_at ? "border-brand-purple" : ""}>
        <div className="flex items-start justify-between gap-4"><div><h2 className="font-bold">{item.title}</h2><p className="mt-1 text-sm text-gray-600">{item.message}</p><p className="mt-2 text-xs text-gray-400">{formatDate(item.created_at)}</p></div>
        {!item.read_at && <form className="shrink-0" action={markNotificationReadAction}><input type="hidden" name="id" value={item.id}/><Button size="sm" variant="secondary">읽음</Button></form>}</div>
        {item.link && <Link href={item.link} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand-purple">바로가기</Link>}
      </Card>)}</div>}
  </div>;
}
