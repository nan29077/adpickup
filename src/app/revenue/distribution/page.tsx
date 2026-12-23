import { publicMetadata } from "@/lib/share-metadata";
import { RevenueGuide } from "@/components/marketing/revenue-guide";

export const dynamic = "force-dynamic";
export function generateMetadata() {
  return publicMetadata("/revenue/distribution", "SNS 배포 가이드", "내 채널과 잘 맞는 브랜드의 숏폼을 게시하고 참여를 인증하는 방법을 확인하세요.");
}

export default function Page() {
  return <RevenueGuide slug="distribution"/>;
}
