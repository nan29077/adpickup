import { RevenueGuide } from "@/components/marketing/revenue-guide";

export const metadata = { title: "블로그 배포 가이드", alternates: { canonical: "/revenue/blog" } };

export default function Page() {
  return <RevenueGuide slug="blog" />;
}
