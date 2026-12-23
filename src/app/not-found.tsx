import { AccountPage } from "@/components/marketing/account-page";
import { LinkButton } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { roleHome } from "@/lib/routes";

export const metadata = { title: "페이지를 찾을 수 없습니다" };

export default async function NotFound() {
  const user = await getCurrentUser();
  const home = user ? (user.status === "pending" ? "/payment/activate" : roleHome(user.role)) : "/login";
  return (
    <AccountPage title="페이지를 찾을 수 없습니다" symbol="404" showPolicies={false}>
      <p>주소가 바뀌었거나 삭제된 페이지입니다. 입력한 주소를 다시 확인해 주세요.</p>
      <div>
        <LinkButton size="lg" href="/">홈으로</LinkButton>
        <LinkButton size="lg" href={home} variant="outline">{user ? "내 대시보드" : "로그인"}</LinkButton>
      </div>
    </AccountPage>
  );
}
