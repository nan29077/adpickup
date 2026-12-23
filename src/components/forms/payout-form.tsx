"use client";

import { useState } from "react";
import { useFormActionState } from "@/components/form";
import { requestPayoutAction } from "@/lib/actions/payout-actions";
import { Field, Input } from "@/components/ui";
import { SubmitButton, FormMessage, FieldError, initialActionState } from "@/components/form";
import { formatKRW } from "@/lib/money";
import { totalRateLabel, withholdingAtRate } from "@/lib/withholding";

export function PayoutForm({ available, minPayout = 1, incomeTaxRate, rrnRequired = false }: {
  available: number;
  minPayout?: number;
  /** 오늘 지급할 때의 소득세율 % (서버에서 계산) */
  incomeTaxRate: number;
  /** 주민등록번호를 반드시 받아야 하는지 (관리자 정책) */
  rrnRequired?: boolean;
}) {
  const [state, formAction] = useFormActionState(requestPayoutAction, initialActionState);
  const [showRrn, setShowRrn] = useState(rrnRequired);
  const [amount, setAmount] = useState("");
  const value = Math.floor(Number(amount));
  const tax = value > 0 ? withholdingAtRate(value, incomeTaxRate) : null;
  const rate = totalRateLabel(incomeTaxRate);

  return (
    <form action={formAction} className="space-y-4">
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-[var(--muted)]">
        출금 가능 금액 <span className="text-lg font-bold text-brand-purple">{formatKRW(available)}</span>
        {minPayout > 1 && <span className="text-xs">최소 출금액 {formatKRW(minPayout)}</span>}
      </p>
      <Field label="출금액(원)" required>
        <Input type="number" inputMode="numeric" name="amount" min={minPayout} max={available} value={amount} onChange={(e) => setAmount(e.target.value)} required />
        <FieldError state={state} name="amount" />
        {tax && (
          <dl className="mt-3 space-y-2 rounded-xl bg-[var(--tint)] p-3 text-sm" aria-live="polite">
            <div className="flex flex-wrap justify-between gap-1 text-[var(--muted)]"><dt>예상 원천징수액 ({rate})</dt><dd>{formatKRW(tax.income_tax + tax.local_tax)}</dd></div>
            <div className="flex flex-wrap justify-between gap-1 font-bold"><dt>예상 실수령액</dt><dd className="text-brand-purple">{formatKRW(tax.net_amount)}</dd></div>
          </dl>
        )}
      </Field>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="은행" required>
          <Input name="bank_name" placeholder="국민은행" maxLength={30} required />
          <FieldError state={state} name="bank_name" />
        </Field>
        <Field label="계좌번호" required>
          <Input name="bank_account_number" placeholder="000-00-000000" inputMode="numeric" required />
          <FieldError state={state} name="bank_account_number" />
        </Field>
        <Field label="예금주" required>
          <Input name="account_holder" maxLength={50} required />
          <FieldError state={state} name="account_holder" />
        </Field>
      </div>

      {/* 주민등록번호 섹션 */}
      <div className="rounded-2xl border border-orange-200 bg-orange-50/60 p-4">
        <div className="mb-3 flex items-start gap-3">
          <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-400 text-xs font-bold text-white">!</div>
          <div>
            <div className="text-sm font-bold text-orange-800">원천징수({rate}) 안내</div>
            <div className="mt-1 text-xs leading-relaxed text-orange-700">
              수익금을 지급할 때 소득세와 지방소득세를 합해 <strong>{rate}</strong>를 원천징수합니다. 세율은 신청일이 아니라 지급일 기준이며, 2027년 1월 1일 지급분부터 2.2%입니다.
              원활한 세무 처리를 위해 주민등록번호를 수집합니다.
              <br />
              <span className="mt-1 block font-semibold text-orange-800">
                수집된 주민등록번호는 원천징수 신고 완료 즉시 폐기되며, 그 외 목적으로 일절 사용되지 않습니다.
              </span>
            </div>
          </div>
        </div>

        {!rrnRequired && <div className="mt-3">
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={showRrn}
              onChange={(e) => setShowRrn(e.target.checked)}
              className="h-4 w-4 shrink-0 rounded border-gray-300 accent-brand-purple"
            />
            주민등록번호를 입력하겠습니다 (선택)
          </label>
        </div>}

        {showRrn && (
          <div className="mt-3">
            <Field label="주민등록번호" required={rrnRequired}>
              <Input
                name="resident_id_number"
                required={rrnRequired}
                placeholder="000000-0000000"
                maxLength={14}
                className="tracking-widest"
                inputMode="numeric"
                autoComplete="off"
              />
              <FieldError state={state} name="resident_id_number" />
            </Field>
            <p className="mt-1.5 text-xs text-orange-600">
              형식: 생년월일 6자리 - 뒤 7자리 (예: 901231-1234567)
            </p>
          </div>
        )}
      </div>

      <FormMessage state={state} />
      <SubmitButton className="w-full sm:w-auto">출금 신청</SubmitButton>
    </form>
  );
}
