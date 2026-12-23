"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Heart, Instagram, Pause, Play, Bookmark, Megaphone } from "lucide-react";

const slides = [
  { tag: "크리에이터 캠페인 플랫폼", title: "나의 콘텐츠가", accent: "수익이 되는 순간", line1: "블로그 리뷰부터 Instagram 피드, 숏폼까지", line2: "내 채널에 어울리는 캠페인을 골라보세요.", button: "캠페인 둘러보기", href: "#campaigns" },
  { tag: "숏폼 제작 가이드", title: "일상 속 아이디어를", accent: "한 편의 숏폼으로", line1: "얼음이 부딪히고 오렌지 과즙이 퍼지는 순간.", line2: "음료 한 잔으로 15초 영상을 기획해 보세요.", button: "영상 예시 보기", href: "/revenue/ai-video#example" },
  { tag: "사진과 글로 참여하기", title: "블로그 글 한 편,", accent: "피드 속 사진 한 장", line1: "주말에 다녀온 카페, 매일 쓰는 뷰티 아이템.", line2: "직접 경험한 이야기를 내 방식으로 전해 보세요.", button: "블로그 배포 보기", href: "/revenue/blog" },
];

function SocialIcons() {
  return <>
    <div className="floating social-ig"><Instagram strokeWidth={2.1} /></div>
    <div className="floating social-yt"><svg viewBox="0 0 32 26"><path d="M11 4q0-2 2-1l15 9q2 1 0 2l-15 9q-2 1-2-1Z" fill="white"/></svg></div>
    <div className="floating social-tt"><svg viewBox="0 0 32 32">
      {["#2ef8f8","#ff2058","white"].map((color,i) => <path key={color} transform={["translate(-1 -1)","translate(1 1)",""][i]} fill={color} d="M17 3h5c.4 4.3 2.6 6.5 7 7v5a14 14 0 0 1-7-2.2v8A8.7 8.7 0 1 1 12.5 12v5.3a3.7 3.7 0 1 0 4.5 3.6z"/>)}
    </svg></div>
  </>;
}

export function ClipHero({ images, dashboard }: { images: string[]; dashboard: string | null }) {
  const [page,setPage] = useState(0);
  const [playing,setPlaying] = useState<boolean | null>(null);
  const [focused,setFocused] = useState(false);
  const swipe = useRef<{x:number; y:number} | null>(null);
  useEffect(() => {
    if (playing === null) {
      const timer = window.setTimeout(() => setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches), 0);
      return () => window.clearTimeout(timer);
    }
    if (!playing || focused) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setPage(n => (n + 1) % slides.length);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [playing,focused]);
  const go = (change: number) => {
    setPlaying(false);
    setPage((page + change + slides.length) % slides.length);
  };
  const slide = slides[page];
  return <section
    className={`clip-hero slide-${page}`}
    aria-label="애드픽업 소개 배너"
    aria-roledescription="캐러셀"
    onTouchStart={event => {
      const start = event.touches[0];
      swipe.current = event.touches.length === 1 && !(event.target as Element).closest("button,a")
        ? { x:start.clientX, y:start.clientY } : null;
    }}
    onTouchCancel={() => { swipe.current = null; }}
    onTouchEnd={event => {
      const start = swipe.current;
      swipe.current = null;
      if (!start) return;
      const end = event.changedTouches[0];
      const dx = end.clientX - start.x;
      if (Math.abs(dx) >= 50 && Math.abs(dx) > 2 * Math.abs(end.clientY - start.y)) go(dx < 0 ? 1 : -1);
    }}
  >
    <div className="wrap hero-grid">
      <div className="hero-copy" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
        <div className="hero-text" key={page} aria-live={playing ? "off" : "polite"}>
          <p className="eyebrow"><span className="sparkle" aria-hidden />{slide.tag}</p>
          <h1>{slide.title}<br/><em>{slide.accent}</em></h1>
          <p className="hero-summary">{slide.line1}<br/>{slide.line2}</p>
        </div>
        <div className="hero-actions">
          <Link className="clip-button primary" href={slide.href}>{slide.button}<ArrowRight size={19}/></Link>
          <Link className="clip-button secondary" href={dashboard || (page === 2 ? "/revenue/instagram" : "/#income")}>
            <Megaphone size={18}/>{dashboard ? "내 대시보드" : page === 2 ? "Instagram 배포" : "수익 구조 보기"}
          </Link>
        </div>
      </div>
      <div className="hero-art" aria-hidden>
        <svg className="orbit" viewBox="0 0 760 480" fill="none">
          <ellipse cx="380" cy="246" rx="385" ry="120" transform="rotate(-17 380 246)" stroke="white" strokeWidth="1.8"/>
          <circle cx="51" cy="389" r="6" fill="white" />
        </svg>
        <i className="glint glint-a"/><i className="glint glint-b"/><i className="glint glint-c"/>
        {page === 0 ? <>
          {[1,0,2].map((offset,i) => (
            <div key={i} className={`clip-reel reel-${i}`}>
              <Image src={images[offset]} fill unoptimized alt="" priority />
              <div className="reel-ui">
                <Play fill="currentColor" strokeWidth={0}/><span className="play-bar"/><Heart fill="currentColor" /><Bookmark />
              </div>
            </div>
          ))}
          <SocialIcons/>
        </> : <div className="hero-story" key={page}>
          <div className="story-landscape">
            <Image fill unoptimized alt="" src={page === 1 ? "/images/site-presets/producer.webp" : "/images/site-presets/writer.webp"} />
          </div>
          <div className="story-print">
            <Image fill unoptimized alt="" src={page === 1 ? "/images/site-presets/juice.webp" : "/images/site-presets/instagram.webp"} />
            {page === 1 ? <Play fill="white" /> : <Instagram />}
          </div>
        </div>}
      </div>
      <div className="slide-controls">
        <span>0{page+1}</span>
        <div className="slide-track"><span style={{ width: `${(page+1)/slides.length*100}%` }}/></div>
        <span className="total">0{slides.length}</span>
        <button type="button" aria-label="이전 배너" onClick={() => go(-1)}><ChevronLeft size={18}/></button>
        <button type="button" aria-label="다음 배너" onClick={() => go(1)}><ChevronRight size={18}/></button>
        <button type="button" aria-label={playing ? "자동 재생 멈추기" : "자동 재생 시작"} onClick={() => setPlaying(!playing)}>
          {playing ? <Pause size={14} fill="currentColor"/> : <Play size={14} fill="currentColor"/>}
        </button>
      </div>
    </div>
  </section>;
}
