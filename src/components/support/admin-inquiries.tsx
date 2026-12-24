"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { IconMessageSquare, IconSend } from "@/components/icons";
import { Button, EmptyState, Input } from "@/components/ui";

type Thread = {
  id: string;
  status: "open" | "waiting" | "resolved";
  updated_at: string;
  last_message: string;
  message_count: number;
  member: { id: string; name: string; email: string; role: string; avatar_url: string | null } | null;
};

type Message = {
  id: string;
  sender: "user" | "admin" | "bot";
  content: string;
  created_at: string;
};

const statusLabel = { open: "답변 중", waiting: "답변 대기", resolved: "답변 완료" } as const;

export function AdminInquiries() {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  /** 가장 최근에 보낸 조회 번호. 늦게 도착한 이전 조회가 다른 회원의 대화로 되돌리지 않게 한다 */
  const loadSeq = useRef(0);

  const load = async (threadId?: string | null) => {
    const query = threadId ? `?thread_id=${encodeURIComponent(threadId)}` : "";
    const seq = ++loadSeq.current;
    const response = await fetch(`/api/support${query}`, { cache: "no-store" }).catch(() => null);
    if (!response?.ok) return;
    const data = await response.json();
    if (seq !== loadSeq.current) return;
    setThreads(data.threads ?? []);
    setSelectedId(data.selected_thread_id ?? null);
    setMessages(data.messages ?? []);
  };

  useEffect(() => {
    void load(selectedId);
    const timer = window.setInterval(() => void load(selectedId), 5000);
    return () => window.clearInterval(timer);
  }, [selectedId]);

  const lastMessage = messages.at(-1)?.id;
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [lastMessage]);

  const selectThread = (threadId: string) => {
    if (threadId === selectedId) return;
    setSelectedId(threadId);
    // 새 대화를 불러오는 동안 이전 회원의 대화와 쓰던 답변이 남아 잘못 보내지 않게 비운다
    setMessages([]);
    setInput("");
    setError("");
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedId || !input.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ thread_id: selectedId, content: input.trim() }),
      }).catch(() => null);
      if (response?.ok) {
        setInput("");
        await load(selectedId);
      } else {
        const data = await response?.json().catch(() => null);
        setError(data?.error ?? "답변을 보내지 못했습니다. 연결을 확인하고 다시 시도해 주세요.");
      }
    } finally {
      setSending(false);
    }
  };

  const updateStatus = async (status: Thread["status"]) => {
    if (!selectedId) return;
    const response = await fetch("/api/support", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ thread_id: selectedId, status }),
    }).catch(() => null);
    setError(response?.ok ? "" : "상태를 바꾸지 못했습니다. 다시 시도해 주세요.");
    await load(selectedId);
  };

  const selected = threads.find((thread) => thread.id === selectedId) ?? null;

  if (threads.length === 0) {
    return <EmptyState title="접수된 회원 문의가 없습니다" description="새 문의가 등록되면 이곳에 표시됩니다." />;
  }

  return (
    <div className="grid overflow-hidden rounded-2xl border border-gray-200 bg-white lg:grid-cols-[310px_1fr]">
      <aside className="flex min-h-0 flex-col border-b border-gray-200 lg:h-[650px] lg:border-b-0 lg:border-r">
        <h2 className="border-b border-gray-100 p-4 font-bold">회원별 문의 <span className="text-brand-purple">{threads.length}</span></h2>
        <div className="max-h-[30dvh] overflow-y-auto lg:max-h-none">
          {threads.map((thread) => (
            <button key={thread.id} type="button" onClick={() => selectThread(thread.id)}
              aria-pressed={selectedId === thread.id}
              className={`flex w-full gap-3 border-b border-gray-100 p-3 text-left transition sm:p-4 ${selectedId === thread.id ? "bg-[var(--tint)]" : "hover:bg-gray-50"}`}>
              {thread.member?.avatar_url
                ? <img src={thread.member.avatar_url} alt="" className="h-10 w-10 shrink-0 rounded-full border border-gray-200 object-cover" />
                : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-purple/10 text-brand-purple"><IconMessageSquare size={19} /></span>}
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <b className="truncate text-sm">{thread.member?.name ?? "탈퇴 회원"}</b>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${thread.status === "waiting" ? "bg-red-100 text-red-700" : thread.status === "resolved" ? "bg-gray-100 text-gray-500" : "bg-green-100 text-green-700"}`}>
                    {statusLabel[thread.status]}
                  </span>
                </span>
                <span className="mt-1 block truncate text-sm text-gray-500">{thread.last_message}</span>
                <span className="mt-1 hidden truncate text-xs text-gray-400 sm:block">{thread.member?.email}</span>
              </span>
            </button>
          ))}
        </div>
      </aside>
      <section className="flex h-[min(70dvh,560px)] min-h-[340px] flex-col lg:h-[650px]">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 p-3 sm:p-4">
          <div><strong>{selected?.member?.name ?? "회원 문의"}</strong><p className="text-xs text-gray-400">{selected?.member?.email}</p></div>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => void updateStatus("open")}>답변 중</Button>
            <Button type="button" size="sm" onClick={() => void updateStatus("resolved")}>답변 완료</Button>
          </div>
        </header>
        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-[var(--canvas)] p-3 sm:p-5">
          {messages.map((message) => (
            <div key={message.id} className={`flex ${message.sender === "admin" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed ${message.sender === "admin" ? "rounded-br-md bg-brand-purple text-white" : message.sender === "bot" ? "rounded-bl-md bg-[var(--tint)]" : "rounded-bl-md bg-white shadow-sm"}`}>
                <b className="mb-1 block text-xs">{message.sender === "admin" ? "관리자" : message.sender === "bot" ? "애드픽업 도우미" : selected?.member?.name}</b>
                {message.content}
              </div>
            </div>
          ))}
        </div>
        {error && <p role="alert" className="border-t border-red-100 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
        <form onSubmit={submit} className="flex items-center gap-2 border-t border-gray-100 p-3 sm:p-4">
          <Input value={input} onChange={(event) => setInput(event.target.value)} maxLength={1000} aria-label="회원에게 보낼 답변" placeholder="답변을 입력하세요" className="flex-1" />
          <Button type="submit" disabled={sending || !input.trim()} className="h-11 w-11 shrink-0 p-0" aria-label="답변 보내기"><IconSend size={19} /></Button>
        </form>
      </section>
    </div>
  );
}
