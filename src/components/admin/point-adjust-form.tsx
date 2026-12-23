"use client";

import { Field, Input, Select } from "@/components/ui";
import { FieldError, FormMessage, SubmitButton, initialActionState, useFormActionState } from "@/components/form";
import { adjustPointsAction } from "@/lib/actions/point-actions";

/** 관리자: 대행사 포인트 지급·차감 (사유 필수) */
export function PointAdjustForm({ agencyId }: { agencyId: string }) {
  const [state, action] = useFormActionState(adjustPointsAction, initialActionState);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[130px_160px_minmax(0,1fr)_auto] sm:items-start">
      <input type="hidden" name="id" value={agencyId} />
      <Field label="구분">
        <Select name="direction" defaultValue="add" aria-label="구분">
          <option value="add">지급</option>
          <option value="deduct">차감</option>
        </Select>
      </Field>
      <Field label="포인트">
        <Input name="amount" type="number" min={1} step={1} inputMode="numeric" placeholder="10000" required />
        <FieldError state={state} name="amount" />
      </Field>
      <Field label="사유">
        <Input name="memo" maxLength={200} placeholder="예: 계좌로 환불 완료" required />
        <FieldError state={state} name="memo" />
      </Field>
      <div className="sm:pt-[26px]">
        <SubmitButton variant="outline" confirmMessage="입력한 내용대로 포인트를 조정할까요?">조정</SubmitButton>
      </div>
      <div className="sm:col-span-4"><FormMessage state={state} /></div>
    </form>
  );
}
