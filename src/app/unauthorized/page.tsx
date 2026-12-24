import { LinkButton } from "@/components/ui";
import { IconShield } from "@/components/icons";
import { AccountPage } from "@/components/marketing/account-page";
import { getCurrentUser } from "@/lib/auth";
import { roleHome } from "@/lib/routes";

export const metadata = { title: "접근 권한 안내", robots: { index: false, follow: false } };

export default async function UnauthorizedPage() {
  const user = await getCurrentUser();
  return (
    <AccountPage title="접근 권한이 없습니다" symbol={<IconShield size={52} strokeWidth={1.7} />} showPolicies={false}>
      <p>{user ? "지금 로그인한 계정으로는 이용할 수 없는 페이지입니다. 내 대시보드에서 계속해 주세요." : "이 페이지를 이용할 수 있는 계정으로 로그인해 주세요."}</p>
      <div>
        <LinkButton size="lg" href="/" variant="outline">홈으로</LinkButton>
        {user
          ? <LinkButton size="lg" href={user.status === "pending" ? "/payment/activate" : roleHome(user.role)}>내 대시보드</LinkButton>
          : <LinkButton size="lg" href="/login">로그인</LinkButton>}
      </div>
    </AccountPage>
  );
}
