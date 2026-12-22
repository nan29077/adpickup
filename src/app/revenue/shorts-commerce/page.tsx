import { RevenueGuide } from "@/components/marketing/revenue-guide";

export const dynamic = "force-dynamic";
export const metadata = { title: "쇼츠 커머스 가이드", alternates: { canonical: "/revenue/shorts-commerce" } };

export default function Page() {
  return <RevenueGuide slug="shorts-commerce"/>;
}
