import { BadgeCheck } from "lucide-react";
import { Card, LinkButton } from "@/components/ui";
import { formatKRW } from "@/lib/money";
import { GENERAL_MEMBER_LABEL, PRO_MEMBER_LABEL } from "@/lib/membership";

export function ProOnlyNotice({ feature, signupFee, compact = false }: { feature: string; signupFee: number; compact?: boolean }) {
  return (
    <Card className={`border-violet-100 bg-gradient-to-br from-[#f6f5ff] to-[#efeaff] ${compact ? "" : "py-9 text-center sm:py-12"}`}>
      <div className={compact ? "flex flex-wrap items-center gap-4" : "space-y-5"}>
        <div className={compact ? "min-w-0 flex-[1_1_360px]" : ""}>
          <div className={`flex items-center gap-2 font-bold text-[var(--ink)] ${compact ? "" : "flex-col text-lg"}`}>
            <BadgeCheck size={compact ? 20 : 30} className="shrink-0 text-brand-purple" aria-hidden />
            {feature} 기능은 {PRO_MEMBER_LABEL} 전용이에요
          </div>
          <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">
            현재 {GENERAL_MEMBER_LABEL}이에요. 가입비 <strong className="text-[#5935d7]">{formatKRW(signupFee)}</strong>을 결제하면 바로 이용할 수 있어요.
          </p>
        </div>
        <LinkButton href="/payment/activate" className="w-full sm:w-auto">가입비 결제하고 {PRO_MEMBER_LABEL} 되기</LinkButton>
      </div>
    </Card>
  );
}
