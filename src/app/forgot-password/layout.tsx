import { publicMetadata } from "@/lib/share-metadata";

export function generateMetadata() {
  return publicMetadata("/forgot-password", "비밀번호 재설정", "가입한 이메일로 인증하고 애드픽업 비밀번호를 다시 설정하세요.");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
