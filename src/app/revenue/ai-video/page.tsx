import { publicMetadata } from "@/lib/share-metadata";
import { RevenueGuide } from "@/components/marketing/revenue-guide";

export const dynamic = "force-dynamic";
export function generateMetadata() {
  return publicMetadata("/revenue/ai-video", "숏폼 영상 제작 가이드", "브랜드의 요청을 한 편의 숏폼으로 만드는 과정과 AI 숏츠 활용법을 알아보세요.");
}

export default function Page() {
  return <RevenueGuide slug="ai-video"/>;
}
