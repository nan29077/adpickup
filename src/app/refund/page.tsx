import type { Metadata } from "next";
import { LegalPage } from "@/components/site/legal-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "환불정책" };

export default function Page() {
  return <LegalPage kind="refund" />;
}
