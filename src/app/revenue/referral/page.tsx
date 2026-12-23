import { publicMetadata } from "@/lib/share-metadata";
import { RevenueGuide } from "@/components/marketing/revenue-guide";

export const dynamic = "force-dynamic";
export function generateMetadata() {
  return publicMetadata("/revenue/referral", "친구 추천 가이드", "애드픽업에 친구를 초대하는 방법과 멘토·멘티의 활동 조건을 확인하세요.");
}

export default function Page() {
  return <RevenueGuide slug="referral"/>;
}
