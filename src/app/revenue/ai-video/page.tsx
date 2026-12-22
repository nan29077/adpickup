import { RevenueGuide } from "@/components/marketing/revenue-guide";

export const dynamic = "force-dynamic";
export const metadata = { title: "숏폼 영상 제작 가이드", alternates: { canonical: "/revenue/ai-video" } };

export default function Page() {
  return <RevenueGuide slug="ai-video"/>;
}
