import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { MemberShell } from "@/components/layout/member-shell";

import "./creator.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "크리에이터",
  robots: { index: false, follow: false },
};

export default async function CreatorLayout({ children }: { children: React.ReactNode }) {
  return <MemberShell user={await requireRole("creator")}>{children}</MemberShell>;
}
