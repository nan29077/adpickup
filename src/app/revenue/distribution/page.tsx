import { RevenueGuide } from "@/components/marketing/revenue-guide";

export const dynamic = "force-dynamic";
export const metadata = { title: "SNS 배포 가이드", alternates: { canonical: "/revenue/distribution" } };

export default function Page() {
  return <RevenueGuide slug="distribution"/>;
}
