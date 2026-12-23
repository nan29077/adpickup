import { publicMetadata } from "@/lib/share-metadata";
import { LegalPage } from "@/components/site/legal-page";

export const dynamic = "force-dynamic";
export function generateMetadata() {
  return publicMetadata("/refund", "환불정책", "애드픽업 결제 상품의 환불 기준과 신청 방법을 안내합니다.");
}

export default function Page() {
  return <LegalPage kind="refund" />;
}
