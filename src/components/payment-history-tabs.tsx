"use client";

import { useState, type ReactNode } from "react";

/** 표는 서버에서 그리고 여기서는 보여 줄 표만 바꾼다. */
export function PaymentHistoryTabs({ tabs }: { tabs: { id: string; label: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  return (
    <section className="pay-history" aria-label="결제 내역">
      <div role="group" aria-label="내역 종류">
        {tabs.map(tab => (
          <button key={tab.id} type="button" aria-pressed={active === tab.id} onClick={() => setActive(tab.id)}>{tab.label}</button>
        ))}
      </div>
      {tabs.map(tab => <div key={tab.id} hidden={active !== tab.id}>{tab.content}</div>)}
    </section>
  );
}
