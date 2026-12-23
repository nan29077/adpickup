"use client";

import * as React from "react";

/**
 * 표가 화면보다 넓을 때(주로 모바일) "옆으로 밀어 보기" 안내와 오른쪽 그림자를 보여 준다.
 * 끝까지 밀면 그림자가 사라진다.
 */
export function TableScroll({ children }: { children: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = React.useState(false);
  const [atEnd, setAtEnd] = React.useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      setOverflow(el.scrollWidth > el.clientWidth + 4);
      setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    if (el.firstElementChild) ro?.observe(el.firstElementChild);
    return () => { el.removeEventListener("scroll", update); ro?.disconnect(); };
  }, []);
  return (
    <div className="relative min-w-0 max-w-full">
      {overflow && (
        <p className="mb-1 text-right text-xs text-[var(--muted)]" aria-hidden>
          ← 옆으로 밀어서 더 보기 →
        </p>
      )}
      <div ref={ref} className="ui-table-scroll" tabIndex={overflow ? 0 : undefined}>
        {children}
      </div>
      {overflow && !atEnd && (
        <div aria-hidden className="pointer-events-none absolute bottom-0 right-0 top-5 w-8 rounded-r-2xl bg-gradient-to-l from-white to-transparent" />
      )}
    </div>
  );
}
