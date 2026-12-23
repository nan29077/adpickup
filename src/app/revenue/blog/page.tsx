import { publicMetadata } from "@/lib/share-metadata";
import { RevenueGuide } from "@/components/marketing/revenue-guide";

export function generateMetadata() {
  return publicMetadata("/revenue/blog", "블로그 배포 가이드", "블로그에 사진과 글을 올리고 캠페인에 참여하는 방법을 알아보세요.");
}

export default function Page() {
  return <RevenueGuide slug="blog" />;
}
