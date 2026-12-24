import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { MemberShell } from "@/components/layout/member-shell";

import "../creator/creator.css";
import "./agency.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "대행사",
  robots: { index: false, follow: false },
};

export default async function AgencyLayout({ children }: { children: React.ReactNode }) {
  return <MemberShell user={await requireRole("advertiser")}>{children}</MemberShell>;
}
