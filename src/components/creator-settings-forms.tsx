"use client";

import { useFormActionState, useResetOnSuccess } from "@/components/form";
import { Card, Field, Input, Select } from "@/components/ui";
import { FieldError, SubmitButton, FormMessage, initialActionState } from "@/components/form";
import { updateNicknameAction, changePasswordAction, updateCreatorEligibilityAction, withdrawAccountAction } from "@/lib/actions/settings-actions";
import type { WithdrawalCheck } from "@/lib/withdrawal";

export function WithdrawalCard({ check, removed = "이름, 이메일, 연락처, 등록한 채널과 AI 숏츠 작업물" }: { check: WithdrawalCheck; removed?: string }) {
  const [state, action] = useFormActionState(withdrawAccountAction, initialActionState);
  const blocked = check.blockers.length > 0;
  return (
    <Card>
      <h2 className="text-lg font-bold text-gray-900">회원 탈퇴</h2>
      <p className="mt-1 text-sm leading-6 text-gray-500">
        탈퇴하면 {removed}이 바로 삭제되며 되돌릴 수 없습니다. 정산과 결제 기록은 법에서 정한 기간 동안 보관합니다.
      </p>
      {blocked ? (
        <div className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-semibold">아래 내용을 마무리하면 탈퇴할 수 있습니다.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">{check.blockers.map((b) => <li key={b.text}>{b.text}</li>)}</ul>
        </div>
      ) : (
        <form action={action} className="mt-4 max-w-md space-y-3">
          {check.notices.length > 0 && (
            <ul className="list-disc space-y-1 rounded-xl bg-amber-50 py-3 pl-8 pr-4 text-sm text-amber-900">{check.notices.map((n) => <li key={n}>{n}</li>)}</ul>
          )}
          <Field label="비밀번호 확인" required>
            <Input type="password" name="withdraw_password" autoComplete="current-password" required />
            <FieldError state={state} name="withdraw_password" />
          </Field>
          <label className="flex min-h-11 items-start gap-2 py-1 text-sm text-gray-700">
            <input type="checkbox" name="agree_withdraw" value="1" required className="h-5 w-5 shrink-0 rounded border-gray-300" />
            안내를 확인했으며, 개인정보 삭제와 회원 탈퇴에 동의합니다.
          </label>
          <FieldError state={state} name="agree_withdraw" />
          <FormMessage state={state} />
          <SubmitButton className="w-full sm:w-auto" variant="danger" confirmLabel="탈퇴하기" confirmMessage={"정말 탈퇴할까요?\n탈퇴 후에는 계정과 개인정보를 복구할 수 없습니다."}>회원 탈퇴</SubmitButton>
        </form>
      )}
    </Card>
  );
}

export function CreatorSettingsForms({
  name,
  email,
  nickname,
  roleLabel,
  referralCode,
  phone,
  joinedAt,
  creatorGender,
  creatorAgeGroup,
  withdrawal,
}: {
  name: string;
  email: string;
  nickname: string;
  roleLabel: string;
  /** 프로회원이 아니면 null (코드 대신 안내 표시) */
  referralCode: string | null;
  phone: string | null;
  joinedAt: string;
  creatorGender: string;
  creatorAgeGroup: string;
  withdrawal: WithdrawalCheck;
}) {
  const [nickState, nickAction] = useFormActionState(updateNicknameAction, initialActionState);
  const [pwState, pwAction] = useFormActionState(changePasswordAction, initialActionState);
  const pwForm = useResetOnSuccess(pwState);
  const [eligibilityState, eligibilityAction] = useFormActionState(updateCreatorEligibilityAction, initialActionState);

  const displayPreview = (nickname.trim() || name);

  return (
    <div className="space-y-6">
      <Card>
        <h2 className="text-lg font-bold text-gray-900">캠페인 참여 자격</h2>
        <p className="mt-1 mb-4 text-sm text-gray-500">운영자의 성별·연령 조건을 판정할 때 사용합니다. 팔로워 수는 인증된 채널 정보를 기준으로 합니다.</p>
        <form action={eligibilityAction} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="성별" required>
            <Select aria-label="성별" name="creator_gender" defaultValue={creatorGender} required>
              <option value="" disabled>선택</option><option value="female">여성</option><option value="male">남성</option><option value="other">기타</option>
            </Select>
          </Field>
          <Field label="연령대" required>
            <Select aria-label="연령대" name="creator_age_group" defaultValue={creatorAgeGroup} required>
              <option value="" disabled>선택</option><option value="teens">10대</option><option value="20s">20대</option><option value="30s">30대</option><option value="40plus">40대 이상</option>
            </Select>
          </Field>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><SubmitButton>참여 자격 저장</SubmitButton><FormMessage state={eligibilityState} /></div>
        </form>
      </Card>
      {/* 닉네임 설정 */}
      <Card>
        <h2 className="text-lg font-bold text-gray-900">닉네임</h2>
        <p className="mt-1 mb-4 text-sm text-gray-500">
          닉네임은 이름이 표기되는 모든 화면(예: <span className="font-semibold">{displayPreview}({roleLabel})</span>)에 표시됩니다.
          실제 이름은 이 설정 화면에서만 확인할 수 있습니다.
        </p>
        <form action={nickAction} className="space-y-3">
          <Field label="닉네임" hint="비워두면 실제 이름으로 표시됩니다. (최대 20자)">
            <Input name="nickname" defaultValue={nickname} maxLength={20} placeholder="예: 영상장인" />
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton>닉네임 저장</SubmitButton>
            <FormMessage state={nickState} />
          </div>
        </form>
      </Card>

      {/* 비밀번호 변경 */}
      <Card>
        <h2 className="text-lg font-bold text-gray-900">비밀번호 변경</h2>
        <p className="mt-1 mb-4 text-sm text-gray-500">보안을 위해 주기적으로 비밀번호를 변경하세요.</p>
        <form ref={pwForm} action={pwAction} className="space-y-3 max-w-md">
          <Field label="현재 비밀번호" required>
            <Input type="password" name="current_password" autoComplete="current-password" />
          </Field>
          <Field label="새 비밀번호" required hint="8자 이상">
            <Input type="password" name="new_password" autoComplete="new-password" />
          </Field>
          <Field label="새 비밀번호 확인" required>
            <Input type="password" name="confirm_password" autoComplete="new-password" />
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton>비밀번호 변경</SubmitButton>
            <FormMessage state={pwState} />
          </div>
        </form>
      </Card>

      {/* 계정 정보 (실제 이름은 여기서만 확인) */}
      <Card>
        <h2 className="text-lg font-bold text-gray-900">계정 정보</h2>
        <p className="mt-1 mb-4 text-sm text-gray-500">실제 이름은 본인만 이 화면에서 확인할 수 있습니다.</p>
        <dl className="space-y-3 text-sm">
          <div className="flex gap-2 sm:gap-4">
            <dt className="w-20 shrink-0 sm:w-28 font-medium text-gray-500">실제 이름</dt>
            <dd className="text-gray-900">{name}</dd>
          </div>
          <div className="flex gap-2 sm:gap-4">
            <dt className="w-20 shrink-0 sm:w-28 font-medium text-gray-500">표시 이름</dt>
            <dd className="text-gray-900">{displayPreview} <span className="text-[var(--muted)]">({roleLabel})</span></dd>
          </div>
          <div className="flex gap-2 sm:gap-4">
            <dt className="w-20 shrink-0 sm:w-28 font-medium text-gray-500">이메일</dt>
            <dd className="text-gray-900">{email}</dd>
          </div>
          <div className="flex gap-2 sm:gap-4">
            <dt className="w-20 shrink-0 sm:w-28 font-medium text-gray-500">전화번호</dt>
            <dd className="text-gray-900">{phone ?? "미등록"}</dd>
          </div>
          <div className="flex gap-2 sm:gap-4">
            <dt className="w-20 shrink-0 sm:w-28 font-medium text-gray-500">추천 코드</dt>
            {referralCode ? (
              <dd className="font-mono font-bold text-brand-purple">{referralCode}</dd>
            ) : (
              <dd className="text-gray-500">가입비를 결제해 프로회원이 되면 추천 코드를 사용할 수 있습니다.</dd>
            )}
          </div>
          <div className="flex gap-2 sm:gap-4">
            <dt className="w-20 shrink-0 sm:w-28 font-medium text-gray-500">가입일</dt>
            <dd className="text-[var(--muted)]">{joinedAt}</dd>
          </div>
        </dl>
      </Card>
      <WithdrawalCard check={withdrawal} />
    </div>
  );
}
