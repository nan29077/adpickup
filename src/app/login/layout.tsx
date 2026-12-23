import { AuthEntry } from "@/components/marketing/auth-entry";
import { publicMetadata } from "@/lib/share-metadata";

export function generateMetadata() {
  return publicMetadata("/login", "로그인", "애드픽업에서 참여 중인 캠페인과 내 수익을 확인하세요.");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AuthEntry mode="login">{children}</AuthEntry>;
}
