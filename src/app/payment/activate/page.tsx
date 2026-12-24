import { redirect } from "next/navigation";
import { CircleCheck, ReceiptText } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { roleHome } from "@/lib/routes";
import { LinkButton } from "@/components/ui";
import { AccountPage } from "@/components/marketing/account-page";
import { SubmitButton } from "@/components/form";
import { retrySignupPaymentAction } from "@/lib/actions/payment-actions";
import { isProMember, PRO_MEMBER_LABEL } from "@/lib/membership";

/** 가입 직후와 결제 완료 후의 안내. 활성 일반회원의 결제는 /creator/upgrade 에서 진행한다. */
export default async function ActivatePage({ searchParams }: { searchParams: Promise<{ method?: string; cancelled?: string }> }) {
  const { method, cancelled } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const db = getDb();
  const isCreator = user.role === "creator";
  const done = isCreator ? isProMember(db, user) : user.status === "active";
  if (done && user.status !== "pending") {
    return (
      <AccountPage title={isCreator ? `${PRO_MEMBER_LABEL}이 되었습니다!` : "가입이 완료되었습니다!"} symbol={<CircleCheck size={48}/>}>
        <p>이제 모든 기능을 이용할 수 있어요.</p>
        <div><LinkButton href={roleHome(user.role)} className="w-full">대시보드로 이동</LinkButton></div>
      </AccountPage>
    );
  }
  if (isCreator && user.status === "active") {
    const params = new URLSearchParams();
    if (method === "gift_certificate") params.set("method", method);
    if (cancelled === "1") params.set("cancelled", "1");
    redirect("/creator/upgrade" + (params.size ? `?${params}` : ""));
  }

  // 가입 절차를 마치지 못한 예전 계정
  const fee = db.settings.fees[user.role];
  const free = user.status === "pending" && (!fee?.signup_fee_enabled || !fee.signup_fee_amount);
  return (
    <AccountPage title="가입비 결제 안내" symbol={<ReceiptText size={46}/>}>
      {free ? (
        <form action={retrySignupPaymentAction}>
          <SubmitButton className="w-full">가입비 없이 시작하기</SubmitButton>
        </form>
      ) : <>
        <p>지금은 이 계정에서 가입비를 결제할 수 없습니다. 문의하기로 연락해 주세요.</p>
        <div><LinkButton href="/contact" className="w-full">문의하기</LinkButton></div>
      </>}
    </AccountPage>
  );
}
