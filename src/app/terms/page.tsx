import { publicMetadata } from "@/lib/share-metadata";
import { LegalPage } from "@/components/site/legal-page";

export const dynamic = "force-dynamic";
export function generateMetadata() {
  return publicMetadata("/terms", "이용약관", "애드픽업 회원 가입과 서비스 이용에 적용되는 약관입니다.");
}

export default function Page() {
  return <LegalPage kind="terms" />;
}
