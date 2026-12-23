import { publicMetadata } from "@/lib/share-metadata";
import { LegalPage } from "@/components/site/legal-page";

export const dynamic = "force-dynamic";
export function generateMetadata() {
  return publicMetadata("/privacy", "개인정보처리방침", "애드픽업의 개인정보 수집과 이용, 보관 및 파기 기준을 안내합니다.");
}

export default function Page() {
  return <LegalPage kind="privacy" />;
}
