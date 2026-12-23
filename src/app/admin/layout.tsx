import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { navForRole } from "@/lib/nav";
import { getDb } from "@/lib/db";
import { requestTodoCount } from "@/lib/queries";
import { displayName } from "@/lib/schema";
import { ConsoleShell } from "@/components/admin/console-shell";
import "./console.css";

export const metadata: Metadata = {
  title: "운영센터",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  const db = getDb();
  const badges = {
    // 승인을 기다리는 광고 + 선발·검수·분쟁 처리를 기다리는 참여
    "/admin/campaigns": db.ad_campaigns.filter(c => c.status === "admin_review").length + db.campaign_participations.filter(p => ["applied","video_submitted","deploy_submitted","disputed"].includes(p.status)).length,
    // 작업자 선정을 기다리는 신청 + 검수를 기다리는 결과물
    "/admin/requests": requestTodoCount(db),
    "/admin/products/orders": db.product_orders.filter(o => o.status === "paid" || o.status === "preparing").length,
    "/admin/inquiries": db.support_threads.filter(t => t.status === "waiting").length + (db.guest_inquiries ?? []).filter(i => i.status === "waiting").length,
    "/admin/payouts": db.payout_requests.filter(p => ["approved","requested"].includes(p.status)).length,
    "/admin/notifications": (db.notifications ?? []).filter(n => n.recipient_id === user.id && !n.read_at).length,
  };
  return <ConsoleShell items={navForRole("admin")} name={displayName(user)} badges={badges}>{children}</ConsoleShell>;
}
