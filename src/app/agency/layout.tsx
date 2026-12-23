import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { navForRole } from "@/lib/nav";
import { ROLE_LABELS, displayName } from "@/lib/schema";
import { AppShell } from "@/components/layout/app-shell";
import { getDb } from "@/lib/db";

import "../creator/creator.css";
import "./agency.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "대행사",
  robots: { index: false, follow: false },
};

export default async function AgencyLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("advertiser");
  const db = getDb();
  return (
    <AppShell
      area="agency"
      nav={navForRole("advertiser")}
      userName={displayName(user)}
      roleLabel={ROLE_LABELS.advertiser}
      avatarUrl={user.avatar_url}
      unreadCount={(db.notifications ?? []).filter((n) => n.recipient_id === user.id && !n.read_at).length}
    >
      {children}
    </AppShell>
  );
}
