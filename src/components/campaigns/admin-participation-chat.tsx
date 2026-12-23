"use client";

import { useState } from "react";
import type { CampaignDirectMessage } from "@/lib/schema";
import { DirectMessageThread } from "./direct-message-thread";

interface Props {
  participationId: string;
  campaignId: string;
  creatorId: string;
  creatorName: string;
  adminId: string;
  adminName: string;
  initialMessages: CampaignDirectMessage[];
  /** 대행사가 담당하는 대화를 관리자가 살펴볼 때: 새 메시지 표시를 하지 않는다 */
  observing?: boolean;
}

/** 관리자 캠페인 관리 화면에서 참여 회원과 주고받는 1:1 대화 (펼쳤을 때만 불러오고 읽음 처리한다) */
export function AdminParticipationChat({ participationId, campaignId, creatorId, creatorName, adminId, adminName, initialMessages, observing = false }: Props) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState(initialMessages);
  const unread = observing ? 0 : messages.filter((m) => !m.read && m.from_role !== "admin").length;
  const panelId = `chat-${participationId}`;
  return (
    <div className="mt-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-11 max-w-full flex-wrap items-center gap-1.5 rounded-xl border border-[var(--line)] bg-white px-3 py-2 text-[13px] font-semibold text-gray-700 hover:border-brand-purple hover:text-brand-purple sm:min-h-9"
      >
        {creatorName}님과 대화{messages.length > 0 ? ` ${messages.length}` : ""}
        {unread > 0 && <span className="rounded-full bg-brand-purple px-1.5 text-[11px] font-bold text-white">새 메시지 {unread}</span>}
      </button>
      {open && (
        <div id={panelId} className="mt-2 min-w-0 max-w-xl rounded-xl border border-[var(--line)] bg-white p-3">
          <DirectMessageThread
            participationId={participationId}
            campaignId={campaignId}
            creatorId={creatorId}
            currentUserId={adminId}
            currentUserName={adminName}
            currentUserRole="admin"
            initialMessages={messages}
            onMessages={setMessages}
          />
        </div>
      )}
    </div>
  );
}
