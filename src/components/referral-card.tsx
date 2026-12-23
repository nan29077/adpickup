"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, ChevronRight, Copy } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { formatKRW } from "@/lib/money";

interface ReferralCardProps {
  referralCode: string;
  referredCount: number;
  referralEarnings: number;
}

export function ReferralLink({ referralCode, origin }: { referralCode: string; origin?: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const [base, setBase] = useState(origin ?? "");
  useEffect(() => {
    if (!origin) setBase(window.location.origin);
  }, [origin]);
  useEffect(() => {
    if (status !== "copied") return;
    const timer = window.setTimeout(() => setStatus("idle"), 2200);
    return () => window.clearTimeout(timer);
  }, [status]);

  const path = `/signup?role=creator&ref=${encodeURIComponent(referralCode)}`;
  const url = `${base.replace(/\/$/, "")}${path}`;
  async function copy() {
    const fullUrl = new URL(url, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setStatus("copied");
    } catch {
      const field = document.createElement("textarea");
      field.value = fullUrl;
      field.readOnly = true;
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      try {
        field.select();
        setStatus(document.execCommand("copy") ? "copied" : "manual");
      } catch {
        setStatus("manual");
      } finally {
        field.remove();
      }
    }
  }

  return (
    <div className="space-y-2 text-sm">
      <p className="flex flex-wrap items-center gap-x-3 text-[var(--muted)]">
        내 추천 코드
        <strong className="select-all break-all tracking-wider text-brand-purple">{referralCode}</strong>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-[1_1_245px] select-all break-all rounded-xl bg-[var(--canvas)] px-3 py-3 text-gray-700">{url}</span>
        <Button type="button" className="flex-auto sm:grow-0" onClick={copy} aria-live="polite">
          {status === "copied" ? <><Check size={16} />복사 완료</> : <><Copy size={16} />링크 복사</>}
        </Button>
      </div>
      {status === "manual" && <p role="status" className="text-sm text-red-700">위 링크를 길게 누르거나 선택해 직접 복사해 주세요.</p>}
    </div>
  );
}

export function ReferralCard({ referralCode, referredCount, referralEarnings }: ReferralCardProps) {
  return (
    <Card>
      <div className="creator-panel-title">
        <h2>멘티 초대</h2>
        <Link href="/creator/referrals">내 멘티 현황 <ChevronRight size={16} /></Link>
      </div>
      <dl className="mb-4 flex flex-wrap gap-x-6 gap-y-2 border-b border-[var(--line)] pb-4 text-sm text-[var(--muted)]">
        <div className="flex flex-wrap items-center gap-2">
          <dt>추천 가입</dt>
          <dd className="text-base font-bold text-[var(--ink)]">{referredCount}명</dd>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <dt>추천 수당</dt>
          <dd className="text-base font-bold text-brand-purple">{formatKRW(referralEarnings)}</dd>
        </div>
      </dl>
      <ReferralLink referralCode={referralCode} />
      <p className="mt-3 text-[13px] text-[var(--muted)]">이 링크로 가입한 크리에이터는 내 멘티로 등록돼요.</p>
    </Card>
  );
}
