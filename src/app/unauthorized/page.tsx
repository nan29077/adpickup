import { LinkButton } from "@/components/ui";
import { IconShield } from "@/components/icons";
import { AccountPage } from "@/components/marketing/account-page";

export const metadata = { title: "접근 권한 안내", robots: { index: false, follow: false } };

export default function UnauthorizedPage() {
  return (
    <AccountPage title="접근 권한이 없습니다" symbol={<IconShield size={52} strokeWidth={1.7} />} showPolicies={false}>
      <p>이 페이지를 이용할 수 있는 계정으로 로그인해 주세요.</p>
      <div>
        <LinkButton size="lg" href="/" variant="outline">홈으로</LinkButton>
        <LinkButton size="lg" href="/login">로그인</LinkButton>
      </div>
    </AccountPage>
  );
}
