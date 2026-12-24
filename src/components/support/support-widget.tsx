"use client";

import Link from "next/link";
import "./support.css";
import { FormEvent, useEffect, useRef, useState } from "react";
import {
  IconBuilding,
  IconChevronLeft,
  IconChevronRight,
  IconFilm,
  IconInfo,
  IconMegaphone,
  IconMessageSquare,
  IconSettings,
  IconShield,
  IconUser,
  IconWallet,
  IconSend,
  IconX,
} from "@/components/icons";
import { getFaqAnswer, getSupportBotReply, faqCategoriesFor, type FaqAudience } from "@/lib/support";
import type { SupportAvailability } from "@/lib/support-hours";

type Message = {
  id: string;
  sender: "user" | "admin" | "bot";
  content: string;
  created_at: string;
};

const greeting: Message = {
  id: "welcome",
  sender: "bot",
  content: "안녕하세요! 애드픽업 문의 도우미예요. 아래 자주 묻는 질문을 선택하거나 궁금한 내용을 직접 입력해 주세요.",
  created_at: new Date(0).toISOString(),
};

// ─── 2단계 FAQ 탐색기 ─────────────────────────────────────────────────────────

type FaqStep = "categories" | "subcategories" | "questions";

const FAQ_CATEGORY_ICONS: Record<string, typeof IconInfo> = {
  "수익 · 정산": IconWallet,
  "캠페인": IconMegaphone,
  "크리에이터": IconFilm,
  "멘토 · 멘티": IconBuilding,
  "광고 · 포인트": IconMegaphone,
  "계정 · 가입": IconUser,
  "서비스 · 기술": IconSettings,
  "정책 · 규정": IconShield,
};

function FaqNavigator({
  onSelect,
  disabled,
  audience,
}: {
  onSelect: (question: string, answer: string) => void;
  disabled: boolean;
  audience?: FaqAudience;
}) {
  const categories = faqCategoriesFor(audience);
  const [step, setStep] = useState<FaqStep>("categories");
  const [catIdx, setCatIdx] = useState<number | null>(null);
  const [subIdx, setSubIdx] = useState<number | null>(null);

  const selectedCat = catIdx !== null ? categories[catIdx] : null;
  const selectedSub =
    selectedCat && subIdx !== null ? selectedCat.subcategories[subIdx] : null;

  const handleCategory = (idx: number) => {
    setCatIdx(idx);
    setSubIdx(null);
    setStep("subcategories");
  };

  const handleSubcategory = (idx: number) => {
    setSubIdx(idx);
    setStep("questions");
  };

  const handleQuestion = (question: string) => {
    const answer = getFaqAnswer(question) ?? getSupportBotReply(question, audience);
    onSelect(question, answer);
  };

  const goBack = () => {
    if (step === "questions") {
      setStep("subcategories");
      setSubIdx(null);
    } else if (step === "subcategories") {
      setStep("categories");
      setCatIdx(null);
    }
  };

  return (
    <div className="sc-support-faq">
      {/* 브레드크럼 헤더 */}
      <div className="sc-support-faq-header">
        {step !== "categories" && (
          <button type="button" onClick={goBack} className="sc-support-faq-back" aria-label="뒤로">
            <IconChevronLeft size={15} />
          </button>
        )}
        <span className="sc-support-faq-title">
          {step === "categories" && "자주 묻는 질문"}
          {step === "subcategories" && selectedCat?.category}
          {step === "questions" && selectedSub?.name}
        </span>
      </div>

      {/* 항목 목록 */}
      <div className="sc-support-faq-list">
        {step === "categories" &&
          categories.map((cat, idx) => {
            const CategoryIcon = FAQ_CATEGORY_ICONS[cat.category] ?? IconInfo;
            return (
              <button
                key={cat.category}
                type="button"
                onClick={() => handleCategory(idx)}
                className="sc-support-faq-item is-category"
              >
                <span className="sc-support-faq-item-main">
                  <span className="sc-support-faq-icon"><CategoryIcon size={14} /></span>
                  {cat.category}
                </span>
                <IconChevronRight size={14} className="sc-support-faq-arrow" />
              </button>
            );
          })}

        {step === "subcategories" &&
          selectedCat?.subcategories.map((sub, idx) => (
            <button
              key={sub.name}
              type="button"
              onClick={() => handleSubcategory(idx)}
              className="sc-support-faq-item is-sub"
            >
              {sub.name}
              <IconChevronRight size={14} className="sc-support-faq-arrow" />
            </button>
          ))}

        {step === "questions" &&
          selectedSub?.faqs.map((faq) => (
            <button
              key={faq.question}
              type="button"
              disabled={disabled}
              onClick={() => handleQuestion(faq.question)}
              className="sc-support-faq-item is-question"
            >
              {faq.question}
            </button>
          ))}
      </div>
    </div>
  );
}

// ─── 메인 위젯 ────────────────────────────────────────────────────────────────

export function SupportWidget({ isAuthenticated, audience, launcherLabel = "문의하기" }: {
  isAuthenticated: boolean;
  audience?: FaqAudience;
  launcherLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  /** 서버에 저장된 상담 내용 */
  const [saved, setSaved] = useState<Message[]>([]);
  /** 이 화면에만 있는 메시지(FAQ 답변, 비회원 대화, 오류 안내). 상담 내용을 새로 불러와도 지우지 않는다 */
  const [local, setLocal] = useState<Message[]>([]);
  const messages = [greeting, ...[...saved, ...local].sort((a, b) => a.created_at.localeCompare(b.created_at))];
  const lastMessageId = messages[messages.length - 1].id;
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [availability, setAvailability] = useState<SupportAvailability | null>(null);
  const [showFaq, setShowFaq] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const supportOpen = availability?.isOpen === true;

  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const viewport = window.visualViewport;
    function fitPanel() {
      if (!panel || !viewport) return;
      // 화면 키보드가 열리면 메시지 입력란을 보이는 뷰포트 안에 둔다.
      const keyboard = window.innerHeight - viewport.height - viewport.offsetTop;
      if (keyboard > 120 && viewport.scale === 1) {
        panel.style.bottom = `${keyboard + 8}px`;
        panel.style.maxHeight = `${viewport.height - 16}px`;
      } else {
        panel.style.removeProperty("bottom");
        panel.style.removeProperty("max-height");
      }
    }
    function handleOutside(event: Event) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        launcherRef.current?.focus({ preventScroll: true });
      }
    }
    panel?.focus({ preventScroll: true });
    fitPanel();
    viewport?.addEventListener("resize", fitPanel);
    viewport?.addEventListener("scroll", fitPanel);
    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      viewport?.removeEventListener("resize", fitPanel);
      viewport?.removeEventListener("scroll", fitPanel);
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const loadAvailability = async () => {
    const response = await fetch("/api/support?availability=1", { cache: "no-store" }).catch(() => null);
    if (!response?.ok) return;
    const data = await response.json();
    setAvailability(data.availability ?? null);
  };

  const loadMessages = async () => {
    if (!isAuthenticated) return;
    const response = await fetch("/api/support", { cache: "no-store" }).catch(() => null);
    if (!response?.ok) return;
    const data = await response.json();
    setAvailability(data.availability ?? null);
    setSaved(data.messages ?? []);
  };

  useEffect(() => {
    if (!open) return;
    void loadAvailability();
    const timer = window.setInterval(() => void loadAvailability(), 60_000);
    return () => window.clearInterval(timer);
  }, [open]);

  // 최신 loadMessages 를 ref 로 들고 있어 의존성 경고 없이 주기 호출한다
  const loadMessagesRef = useRef(loadMessages);
  loadMessagesRef.current = loadMessages;
  useEffect(() => {
    if (!open || !isAuthenticated) return;
    void loadMessagesRef.current();
    const timer = window.setInterval(() => void loadMessagesRef.current(), 5000);
    return () => window.clearInterval(timer);
  }, [open, isAuthenticated]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [lastMessageId, open]);

  const addBotMessage = (content: string) => {
    setLocal((current) => [
      ...current,
      {
        id: `bot-${Date.now()}`,
        sender: "bot",
        content,
        created_at: new Date().toISOString(),
      },
    ]);
  };

  const addUserMessage = (content: string) => {
    setLocal((current) => [
      ...current,
      {
        id: `user-${Date.now()}`,
        sender: "user",
        content,
        created_at: new Date().toISOString(),
      },
    ]);
  };

  const send = async (content: string) => {
    const value = content.trim();
    if (!value || sending || !supportOpen) return;
    setInput("");
    setShowFaq(false);

    if (!isAuthenticated) {
      addUserMessage(value);
      setTimeout(() => addBotMessage(getSupportBotReply(value, audience)), 300);
      return;
    }

    setSending(true);
    try {
      const response = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: value }),
      }).catch(() => null);
      if (response?.ok) {
        await loadMessages();
      } else {
        // 보내지 못한 글은 다시 보낼 수 있게 입력란에 되돌린다
        setInput((current) => current || value);
        const data = await response?.json().catch(() => null);
        if (data?.availability) setAvailability(data.availability);
        addBotMessage(String(data?.error ?? "문의를 보내지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요."));
      }
    } finally {
      setSending(false);
    }
  };

  // FAQ 선택 시 질문+답변을 바로 채팅에 표시
  const handleFaqSelect = (question: string, answer: string) => {
    setShowFaq(false);
    addUserMessage(question);
    setTimeout(() => addBotMessage(answer), 300);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(input);
  };

  return (
    <div className={`sc-support ${open ? "is-open" : ""}`} ref={rootRef}>
      {open && (
        <section className="sc-support-panel" role="dialog" aria-label="회원 문의 채팅" ref={panelRef} tabIndex={-1}>
          {/* 헤더 */}
          <div className="sc-support-head">
            <div>
              <strong>애드픽업 문의</strong>
              <span><i /> 상담 챗봇 · 관리자 연결</span>
            </div>
            <button type="button" onClick={() => { setOpen(false); launcherRef.current?.focus({ preventScroll: true }); }} aria-label="문의창 닫기">
              <IconX size={20} />
            </button>
          </div>

          {/* 운영 시간 배너 */}
          <div className={`sc-support-hours ${supportOpen ? "is-open" : "is-closed"}`}>
            {availability
              ? supportOpen
                ? `문의 가능 · ${availability.label}`
                : availability.closedMessage
              : "문의 가능 시간을 확인하고 있습니다."}
          </div>

          {/* 메시지 영역 */}
          <div ref={scrollRef} className="sc-support-messages">
            {messages.map((message) => (
              <div key={message.id} className={`sc-support-message is-${message.sender}`}>
                {message.sender !== "user" && (
                  <span className="sc-support-speaker">
                    {message.sender === "admin" ? "관리자" : "애드픽업 도우미"}
                  </span>
                )}
                <p>{message.content}</p>
              </div>
            ))}
            {!isAuthenticated && (
              <p className="sc-support-login-note">
                <Link href="/contact">비회원 문의 남기기</Link> 또는 <Link href="/login">로그인</Link>하고 상담하기
              </p>
            )}
          </div>

          {/* FAQ 탐색기 (토글 가능) */}
          {showFaq ? (
            <FaqNavigator audience={audience} onSelect={handleFaqSelect} disabled={false} />
          ) : (
            <button
              type="button"
              className="sc-support-faq-toggle"
              onClick={() => setShowFaq(true)}
            >
              자주 묻는 질문 보기
            </button>
          )}

          {/* 입력 폼 */}
          <form onSubmit={submit} className="sc-support-form">
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              maxLength={1000}
              disabled={!supportOpen}
              placeholder={
                supportOpen ? "문의 내용을 입력해 주세요" : "문의 가능 시간에 이용해 주세요"
              }
              aria-label="문의 내용"
            />
            <button
              type="submit"
              disabled={sending || !input.trim() || !supportOpen}
              aria-label="문의 보내기"
            >
              <IconSend size={19} />
            </button>
          </form>
        </section>
      )}
      <button
        type="button"
        ref={launcherRef}
        className="sc-support-launcher"
        aria-haspopup="dialog"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={open ? "문의 닫기" : launcherLabel}
      >
        {open ? <IconX size={23} /> : <IconMessageSquare size={23} />}
        <span>{open ? "문의 닫기" : launcherLabel}</span>
      </button>
    </div>
  );
}
