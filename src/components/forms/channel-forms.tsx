"use client";

import { useEffect, useRef } from "react";
import { Field, Input, Select } from "@/components/ui";
import { FieldError, FormMessage, SubmitButton, initialActionState, useFormActionState, type ActionState } from "@/components/form";
import { addSocialAction } from "@/lib/actions/social-actions";
import { addYoutubeChannelAction } from "@/lib/actions/commerce-actions";
import { ALL_SOCIAL_PLATFORMS, SOCIAL_PLATFORM_LABELS } from "@/lib/schema";

/** 등록에 성공하면 다음 채널을 바로 입력할 수 있도록 입력칸을 비운다 (오류일 때는 입력값 유지) */
function useResetOnSuccess(state: ActionState) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return ref;
}

export function SocialAccountForm() {
  const [state, action] = useFormActionState(addSocialAction, initialActionState);
  const ref = useResetOnSuccess(state);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="플랫폼">
          <Select name="platform" defaultValue="youtube">
            {ALL_SOCIAL_PLATFORMS.map((p) => (
              <option key={p} value={p}>{SOCIAL_PLATFORM_LABELS[p]}</option>
            ))}
          </Select>
        </Field>
        <Field label="계정명" required>
          <Input name="account_name" placeholder="@channel" maxLength={80} required />
          <FieldError state={state} name="account_name" />
        </Field>
        <Field label="채널 URL" required>
          <Input name="channel_url" inputMode="url" placeholder="https://..." maxLength={500} required />
          <FieldError state={state} name="channel_url" />
        </Field>
        <Field label="팔로워 수">
          <Input type="number" name="follower_count" min={0} defaultValue={0} />
          <FieldError state={state} name="follower_count" />
        </Field>
      </div>
      <FormMessage state={state} />
      <SubmitButton size="sm">채널 등록</SubmitButton>
    </form>
  );
}

export function YoutubeChannelForm() {
  const [state, action] = useFormActionState(addYoutubeChannelAction, initialActionState);
  const ref = useResetOnSuccess(state);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="채널명" required>
          <Input name="channel_name" placeholder="예: 하루의 꿀템방" maxLength={80} required />
          <FieldError state={state} name="channel_name" />
        </Field>
        <Field label="채널 URL" required>
          <Input name="channel_url" inputMode="url" placeholder="https://youtube.com/@..." maxLength={500} required />
          <FieldError state={state} name="channel_url" />
        </Field>
        <Field label="핸들(@)">
          <Input name="channel_handle" placeholder="@dailyclip" maxLength={80} />
        </Field>
        <Field label="구독자 수">
          <Input type="number" name="subscriber_count" min={0} defaultValue={0} />
          <FieldError state={state} name="subscriber_count" />
        </Field>
        <Field label="채널 주제/소개" className="sm:col-span-2 lg:col-span-4">
          <Input name="description" placeholder="예: 뷰티·생활 꿀템 리뷰 채널" maxLength={300} />
        </Field>
      </div>
      <FormMessage state={state} />
      <SubmitButton size="sm">운영 채널 등록</SubmitButton>
    </form>
  );
}
