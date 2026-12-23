"use client";

import { CircleAlert } from "lucide-react";
import { AccountPage } from "@/components/marketing/account-page";
import { Button, LinkButton } from "@/components/ui";
import { useEffect } from "react";

export default function GlobalRouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <AccountPage title="일시적인 오류가 발생했습니다" symbol={<CircleAlert size={52} strokeWidth={1.7} />} showPolicies={false}>
      <p>
        잠시 후 다시 시도해 주세요. 문제가 계속되면 고객센터로 알려 주세요.
        {error.digest && <span className="mt-1 block text-xs">오류 코드 {error.digest}</span>}
      </p>
      <div>
        <Button type="button" size="lg" onClick={reset}>다시 시도</Button>
        <LinkButton href="/" size="lg" variant="outline">홈으로</LinkButton>
      </div>
    </AccountPage>
  );
}
