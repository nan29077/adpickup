import { publicMetadata } from "@/lib/share-metadata";
import { RevenueGuide } from "@/components/marketing/revenue-guide";

export function generateMetadata() {
  return publicMetadata("/revenue/instagram", "Instagram 배포 가이드", "피드와 릴스 중 내 채널에 어울리는 캠페인을 골라 참여해 보세요.");
}

export default function Page() {
  return <RevenueGuide slug="instagram" />;
}
