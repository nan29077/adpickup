import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { AccountPage } from "@/components/marketing/account-page";
import { AuthEntry } from "@/components/marketing/auth-entry";
import { getDb } from "@/lib/db";
import { creatorSignupFee } from "@/lib/marketing";
import { formatKRW } from "@/lib/money";
import { publicMetadata } from "@/lib/share-metadata";

export function generateMetadata() {
  return publicMetadata("/signup", "회원가입", "추천 코드로 애드픽업에 가입하고 내 채널에 맞는 캠페인을 찾아보세요.");
}

export default function Layout({ children }: { children: React.ReactNode }) {
  const fee = creatorSignupFee(getDb().settings);
  return (
    <AuthEntry mode="signup">
      <AccountPage title="회원가입">
        <div className="sc-auth-fee">
          <p>
            <strong>프로회원 가입비 {formatKRW(fee)}{fee > 0 && " (1회)"}</strong>
            <Link href="/#membership" target="_blank" rel="noopener">
              가입·결제 안내 <ArrowUpRight size={15} aria-hidden />
              <span className="sr-only">새 창에서 열기</span>
            </Link>
          </p>
          {fee > 0
            ? "가입 후 결제 화면에서 일반회원으로 계속 둘러보거나, 프로회원으로 전환해 캠페인에 참여할 수 있어요."
            : "현재는 가입과 동시에 프로회원으로 시작해요."}
        </div>
        {children}
      </AccountPage>
    </AuthEntry>
  );
}
