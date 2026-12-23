"use client";

import { useState } from "react";
import type { CampaignDirectMessage } from "@/lib/schema";
import { DirectMessageThread } from "./direct-message-thread";

/** 대행사 광고 상세에서 참여 회원과 주고받는 1:1 대화 */
export function AgencyParticipationChat({ participationId, campaignId, creatorId, creatorName, agencyId, agencyName, initialMessages }: {
  participationId: string;
  campaignId: string;
  creatorId: string;
  creatorName: string;
  agencyId: string;
  agencyName: string;
  initialMessages: CampaignDirectMessage[];
}) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState(initialMessages);
  const unread = messages.filter((m) => !m.read && m.from_role !== "advertiser").length;
  const panelId = `chat-${participationId}`;
  return (
    <div className="mt-3">
      <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-11 max-w-full flex-wrap items-center gap-1.5 rounded-xl border border-[var(--line)] bg-white px-3 py-2 text-[13px] font-semibold text-gray-700 hover:border-brand-purple hover:text-brand-purple">
        {creatorName}님과 대화{messages.length > 0 ? ` ${messages.length}` : ""}
        {unread > 0 && <span className="rounded-full bg-brand-purple px-1.5 text-[11px] font-bold text-white">새 메시지 {unread}</span>}
      </button>
      {open && (
        <div id={panelId} className="mt-2 min-w-0 max-w-xl rounded-xl border border-[var(--line)] bg-white p-3">
          <DirectMessageThread participationId={participationId} campaignId={campaignId} creatorId={creatorId}
            currentUserId={agencyId} currentUserName={agencyName} currentUserRole="advertiser"
            initialMessages={messages} onMessages={setMessages} />
        </div>
      )}
    </div>
  );
}
