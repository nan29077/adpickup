"use client";

import { useState, useTransition, useRef, useEffect } from "react";
import type { CampaignDirectMessage } from "@/lib/schema";

interface Props {
  participationId: string;
  campaignId: string;
  creatorId: string;
  currentUserId: string;
  currentUserName: string;
  currentUserRole: "advertiser" | "admin" | "creator";
  initialMessages: CampaignDirectMessage[];
  /** 대화가 갱신되거나 읽음 처리되면 부모의 안 읽음 표시도 맞춘다 */
  onMessages?: (messages: CampaignDirectMessage[]) => void;
}

function formatTime(isoString: string) {
  const d = new Date(isoString);
  return d.toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function DirectMessageThread({
  participationId,
  campaignId,
  creatorId,
  currentUserName,
  currentUserRole,
  initialMessages,
  onMessages,
}: Props) {
  const [messages, setMessages] = useState<CampaignDirectMessage[]>(initialMessages);
  const [text, setText] = useState("");
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const onMessagesRef = useRef(onMessages);
  useEffect(() => {
    onMessagesRef.current = onMessages;
  }, [onMessages]);

  useEffect(() => {
    // 대화 목록만 아래로 내린다 (scrollIntoView 는 바깥 화면까지 채팅 위치로 끌고 간다)
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length]);

  // 대화를 열어 둔 동안 새 메시지를 불러오고 상대방 메시지를 읽음 처리한다
  useEffect(() => {
    let alive = true;
    const url = "/api/campaigns/direct-messages";
    const sync = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(`${url}?participation_id=${encodeURIComponent(participationId)}`, { cache: "no-store" });
        if (!res.ok || !alive) return;
        let list = (await res.json()) as CampaignDirectMessage[];
        if (list.some((m) => !m.read && m.from_role !== currentUserRole)) {
          const read = await fetch(url, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ participation_id: participationId }),
          });
          if (read.ok) list = list.map((m) => (m.from_role !== currentUserRole ? { ...m, read: true } : m));
        }
        if (!alive) return;
        setMessages(list);
        onMessagesRef.current?.(list);
      } catch {
        // 일시적인 통신 오류는 다음 주기에 다시 시도한다
      }
    };
    void sync();
    const timer = window.setInterval(() => void sync(), 15_000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [participationId, currentUserRole]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  async function handleSend() {
    const trimmed = text.trim();
    if (!trimmed) return;
    startTransition(async () => {
      const res = await fetch("/api/campaigns/direct-messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaign_id: campaignId,
          participation_id: participationId,
          creator_id: creatorId,
          from_role: currentUserRole,
          from_name: currentUserName,
          content: trimmed,
        }),
      });
      if (res.ok) {
        const newMsg = await res.json();
        setMessages((prev) => (prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]));
        setText("");
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error ?? "메시지 전송에 실패했습니다.");
      }
    });
  }

  const unreadCount = messages.filter(
    (m) => !m.read && m.from_role !== currentUserRole
  ).length;

  return (
    <div className="flex flex-col">
      {toast && (
        <div className="fixed top-4 left-1/2 z-[310] -translate-x-1/2 rounded-xl bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}

      {unreadCount > 0 && (
        <div className="mb-2 flex items-center gap-1.5 rounded-xl bg-[var(--tint)] px-3 py-2 text-xs font-semibold text-[#55448b] border border-[#e2dcff]">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-brand-purple text-white text-[10px] font-bold">
            {unreadCount}
          </span>
          읽지 않은 메시지가 있습니다
        </div>
      )}

      <div ref={listRef} className="flex flex-col gap-2 max-h-64 overflow-y-auto px-1 py-2 rounded-xl bg-gray-50 border border-gray-100">
        {messages.length === 0 ? (
          <p className="text-center text-xs text-gray-400 py-8">아직 메시지가 없습니다. 첫 메시지를 보내보세요!</p>
        ) : (
          messages.map((m) => {
            const isMine = m.from_role === currentUserRole;
            return (
              <div
                key={m.id}
                className={["flex", isMine ? "justify-end" : "justify-start"].join(" ")}
              >
                <div className={["max-w-[75%]", isMine ? "items-end" : "items-start", "flex flex-col"].join(" ")}>
                  {!isMine && (
                    <span className="text-[10px] text-gray-500 mb-0.5 ml-1">{m.from_name}</span>
                  )}
                  <div
                    className={[
                      "rounded-2xl px-4 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]",
                      isMine
                        ? "bg-brand-purple text-white rounded-tr-sm"
                        : "bg-white text-gray-800 border border-gray-200 rounded-tl-sm shadow-sm",
                    ].join(" ")}
                  >
                    {m.content}
                  </div>
                  <span className="text-[10px] text-gray-400 mt-0.5 px-1">
                    {formatTime(m.created_at)}
                    {isMine && (
                      <span className="ml-1">{m.read ? "읽음" : "전송됨"}</span>
                    )}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="mt-2 flex gap-2">
        <input
          type="text"
          placeholder="메시지를 입력하세요..."
          aria-label="메시지"
          maxLength={3000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              handleSend();
            }
          }}
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-purple/30"
        />
        <button
          onClick={handleSend}
          disabled={isPending || !text.trim()}
          className="min-h-11 shrink-0 rounded-xl bg-brand-purple px-4 py-2 text-sm font-semibold text-white hover:bg-[#532bd9] disabled:opacity-50 shrink-0"
        >
          전송
        </button>
      </div>
    </div>
  );
}
