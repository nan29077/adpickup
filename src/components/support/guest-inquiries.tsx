"use client";

import { Card, Textarea } from "@/components/ui";
import { FormMessage, SubmitButton, initialActionState, useFormActionState } from "@/components/form";
import { closeGuestInquiryAction, replyGuestInquiryAction } from "@/lib/actions/inquiry-actions";
import { formatDateTime } from "@/lib/date";
import type { GuestInquiry } from "@/lib/schema";

function ReplyForm({ id }: { id: string }) {
  const [state, action] = useFormActionState(replyGuestInquiryAction, initialActionState);
  return (
    <div className="mt-3 space-y-2">
      <form action={action} className="space-y-2">
        <input type="hidden" name="id" value={id} />
        <Textarea name="reply" aria-label="답변 내용" rows={3} maxLength={5000} placeholder="이메일로 보낼 답변을 입력하세요" required />
        <FormMessage state={state} />
        <SubmitButton className="w-full sm:w-auto">답변 메일 보내기</SubmitButton>
      </form>
      <form action={closeGuestInquiryAction}>
        <input type="hidden" name="id" value={id} />
        <SubmitButton className="w-full sm:w-auto" variant="ghost" confirmMessage="답변 메일을 보내지 않고 처리 완료로 바꿀까요?">메일 없이 완료</SubmitButton>
      </form>
    </div>
  );
}

/** 비회원 문의 목록 (답변 대기 먼저) */
export function GuestInquiries({ items }: { items: GuestInquiry[] }) {
  const waiting = items.filter((i) => i.status === "waiting").length;
  return (
    <Card>
      <h2 id="guest" className="flex scroll-mt-24 flex-wrap items-center gap-2 text-lg font-bold">비회원 문의 <span className="rounded-full bg-[var(--tint)] px-3 py-1 text-sm font-semibold text-brand-purple">답변 대기 {waiting}건</span></h2>
      <p className="mt-1 text-sm text-gray-500">로그인하지 않은 방문자의 문의입니다. 답변은 이메일로 전송됩니다.</p>
      {items.length === 0 ? (
        <p className="mt-4 rounded-xl bg-gray-50 px-4 py-6 text-center text-sm text-gray-500">접수된 비회원 문의가 없습니다.</p>
      ) : (
        <ul className="mt-4 divide-y divide-gray-100">
          {items.map((item) => (
            <li key={item.id} className="min-w-0 py-4 [overflow-wrap:anywhere]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <b className="text-gray-900">{item.name}</b>
                <span className="break-all text-gray-500">{item.email}</span>
                <time dateTime={item.created_at} className="text-[13px] text-[var(--muted)]">{formatDateTime(item.created_at)}</time>
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${item.status === "waiting" ? "bg-red-100 text-red-700" : "bg-gray-100 text-gray-600"}`}>{item.status === "waiting" ? "답변 대기" : "처리 완료"}</span>
              </div>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-gray-700">{item.content}</p>
              {item.reply && <p className="mt-2 whitespace-pre-wrap break-words rounded-xl bg-[var(--tint)] px-4 py-3 text-sm leading-6 text-gray-700"><b className="text-brand-purple">보낸 답변</b>{"\n"}{item.reply}</p>}
              {item.status === "waiting" && <ReplyForm id={item.id} />}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
