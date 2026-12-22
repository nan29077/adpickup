import { RevenueGuide } from "@/components/marketing/revenue-guide";

export const dynamic = "force-dynamic";
export const metadata = { title: "친구 추천 가이드", alternates: { canonical: "/revenue/referral" } };

export default function Page() {
  return <RevenueGuide slug="referral"/>;
}
