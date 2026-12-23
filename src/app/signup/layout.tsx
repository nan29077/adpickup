import { publicMetadata } from "@/lib/share-metadata";

export function generateMetadata() {
  return publicMetadata("/signup", "회원가입", "추천 코드로 애드픽업에 가입하고 내 채널에 맞는 캠페인을 찾아보세요.");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
