import { publicMetadata } from "@/lib/share-metadata";
import { RevenueGuide } from "@/components/marketing/revenue-guide";

export const dynamic = "force-dynamic";
export function generateMetadata() {
  return publicMetadata("/revenue/shorts-commerce", "쇼츠 커머스 가이드", "영상으로 상품을 추천하고 판매 실적에 따른 수수료를 확인하는 방법을 알아보세요.");
}

export default function Page() {
  return <RevenueGuide slug="shorts-commerce"/>;
}
