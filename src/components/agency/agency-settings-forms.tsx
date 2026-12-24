"use client";

import { useFormActionState, useResetOnSuccess } from "@/components/form";
import { Card, Field, Input } from "@/components/ui";
import { SubmitButton, FormMessage, initialActionState } from "@/components/form";
import { updateAgencyBusinessAction, updateNicknameAction, changePasswordAction } from "@/lib/actions/settings-actions";
import { BusinessFields, type BusinessValues } from "@/components/agency/business-fields";
import { NotificationPrefsForm } from "@/components/settings/notification-prefs-form";
import { WithdrawalCard } from "@/components/creator-settings-forms";
import type { WithdrawalCheck } from "@/lib/withdrawal";
import type { NotificationCategory } from "@/lib/schema";

export function AgencySettingsForms({ name, email, nickname, joinedAt, business, prefs, withdrawal }: {
  name: string;
  email: string;
  nickname: string;
  joinedAt: string;
  business: BusinessValues;
  prefs: Partial<Record<NotificationCategory, boolean>>;
  withdrawal: WithdrawalCheck;
}) {
  const [nickState, nickAction] = useFormActionState(updateNicknameAction, initialActionState);
  const [bizState, bizAction] = useFormActionState(updateAgencyBusinessAction, initialActionState);
  const [pwState, pwAction] = useFormActionState(changePasswordAction, initialActionState);
  const pwForm = useResetOnSuccess(pwState);
  return (
    <div className="space-y-6">
      <Card>
        <h2 className="text-lg font-bold text-gray-900">표시 이름</h2>
        <p className="mb-4 mt-1 text-sm text-gray-500">회원과 나누는 대화에 표시되는 이름입니다. 비워 두면 업체명으로 표시됩니다.</p>
        <form action={nickAction} className="space-y-3">
          <Field label="표시 이름" hint="최대 20자">
            <Input name="nickname" defaultValue={nickname} maxLength={20} placeholder={name} />
          </Field>
          <div className="flex flex-wrap items-center gap-3"><SubmitButton>저장</SubmitButton><FormMessage state={nickState} /></div>
        </form>
      </Card>

      <Card>
        <h2 id="business" className="scroll-mt-24 text-lg font-bold text-gray-900">사업자 정보</h2>
        <p className="mb-4 mt-1 text-sm text-gray-500">정산 확인과 세금계산서 발행에 사용합니다. 회원에게는 공개되지 않습니다.</p>
        <form action={bizAction} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><BusinessFields state={bizState} values={business} /></div>
          <div className="flex flex-wrap items-center gap-3"><SubmitButton>저장</SubmitButton><FormMessage state={bizState} /></div>
        </form>
      </Card>

      <Card>
        <h2 className="text-lg font-bold text-gray-900">알림 받기</h2>
        <p className="mb-4 mt-1 text-sm text-gray-500">받고 싶은 알림을 선택하세요.</p>
        <NotificationPrefsForm prefs={prefs} />
      </Card>

      <Card>
        <h2 className="text-lg font-bold text-gray-900">비밀번호 변경</h2>
        <form ref={pwForm} action={pwAction} className="mt-4 max-w-md space-y-3">
          <Field label="현재 비밀번호" required>
            <Input type="password" name="current_password" autoComplete="current-password" />
          </Field>
          <Field label="새 비밀번호" required hint="8자 이상">
            <Input type="password" name="new_password" autoComplete="new-password" />
          </Field>
          <Field label="새 비밀번호 확인" required>
            <Input type="password" name="confirm_password" autoComplete="new-password" />
          </Field>
          <div className="flex flex-wrap items-center gap-3"><SubmitButton>비밀번호 변경</SubmitButton><FormMessage state={pwState} /></div>
        </form>
      </Card>

      <Card>
        <h2 className="text-lg font-bold text-gray-900">계정 정보</h2>
        <dl className="mt-4 space-y-3 text-sm">
          {[["업체명", name], ["이메일", email], ["계정 유형", "대행사"], ["가입일", joinedAt]].map(([label, value]) => (
            <div key={label} className="flex gap-2 sm:gap-4">
              <dt className="w-20 shrink-0 font-medium text-gray-500 sm:w-28">{label}</dt>
              <dd className="min-w-0 break-all text-gray-900">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <WithdrawalCard check={withdrawal} removed="업체명, 이메일, 사업자 정보와 연락처" />
    </div>
  );
}
