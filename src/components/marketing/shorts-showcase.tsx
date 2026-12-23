"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Play, Sparkles, X } from "lucide-react";

const clips = [
  {
    id: "matcha", name: "말차 라테", title: "두 가지 색이 만나는 순간",
    description: "투명한 잔에 우유를 먼저 담고 말차를 천천히 부어 보세요. 카메라를 잔 높이에 맞추면 초록빛이 퍼지는 모습이 선명해요.",
    alt: "우유와 얼음 위에 초록색 말차를 붓는 모습",
  },
  {
    id: "sneaker", name: "러닝화", title: "하늘을 배경으로 가볍게",
    description: "푸른 하늘을 배경으로 신발 옆선을 담아 보세요. 발끝을 살짝 올리고 밑창 아래에 여백을 남기면 공중에 떠 있는 느낌이 나요.",
    alt: "구름이 떠 있는 파란 하늘을 배경으로 한 러닝화",
  },
  {
    id: "orange", name: "오렌지 에이드", title: "얼음에 닿는 빛까지 담기",
    description: "유리잔 옆에서 빛을 비춰 얼음의 윤곽을 살려 보세요. 잔 옆에 오렌지 한 조각을 놓으면 음료의 맛과 색이 함께 전해져요.",
    alt: "얼음과 오렌지 조각을 넣은 음료",
  },
];

export function ShortsShowcase() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState<number | null>(null);
  const current = index === null ? null : clips[index];
  function open(i: number) {
    setIndex(i);
    dialog.current?.showModal();
  }

  return <section className="wrap shorts-showcase" id="showcase" aria-labelledby="showcase-heading">
    <div className="showcase-intro">
      <p><Sparkles size={17} aria-hidden /> 숏폼 작업 예시</p>
      <h2 id="showcase-heading">5초로 보는 <br />숏폼 아이디어</h2>
      <p>같은 제품도 빛과 구도에 따라 달라져요.<br />영상을 골라 촬영 팁을 확인해 보세요.</p>
      <Link href="/revenue/ai-video#example">15초 영상 기획법 보기 <ArrowRight size={17} aria-hidden /></Link>
    </div>
    <div className="showcase-clips">
      {clips.map((clip, i) => <button type="button" key={clip.id} aria-label={clip.name + " 영상 재생"} aria-haspopup="dialog" onClick={() => open(i)}>
        <Image fill unoptimized src={`/images/clips/${clip.id}.webp`} alt="" />
        <span className="showcase-play"><Play fill="currentColor" size={18} aria-hidden /></span>
        <span className="showcase-name">{clip.name}</span>
      </button>)}
    </div>
    <dialog ref={dialog} className="showcase-player" aria-labelledby="clip-name"
      onClose={() => setIndex(null)} onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div>
        <button type="button" className="showcase-close" aria-label="영상 닫기" onClick={() => dialog.current?.close()}><X size={22}/></button>
        {current && index !== null && <>
          <video key={current.id} controls muted playsInline autoPlay aria-label={current.alt}
            poster={`/images/clips/${current.id}.webp`} src={`/images/clips/${current.id}.mp4`} />
          <div className="showcase-tip" aria-live="polite">
            <p>{current.name} 촬영 팁</p>
            <h3 id="clip-name">{current.title}</h3>
            <p>{current.description}</p>
            <div>
              <button type="button" aria-label="이전 영상" onClick={() => setIndex((index + clips.length - 1) % clips.length)}><ChevronLeft size={20}/></button>
              <span>{index + 1} / {clips.length}</span>
              <button type="button" aria-label="다음 영상" onClick={() => setIndex((index + 1) % clips.length)}><ChevronRight size={20}/></button>
            </div>
          </div>
        </>}
      </div>
    </dialog>
  </section>;
}
