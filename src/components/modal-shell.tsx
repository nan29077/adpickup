"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { openModalFlag } from "@/lib/modal-flag";

/** 상세 창과 확인 창에 같은 포커스 처리와 모바일 스크롤 영역을 적용한다. */
export function ModalShell({
  onClose,
  label,
  panelClassName,
  children,
  before,
  alert = false,
}: {
  onClose: () => void;
  label: string;
  panelClassName: string;
  children: ReactNode;
  before?: ReactNode;
  alert?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const restore = openModalFlag();
    dialog.showModal();
    return () => {
      dialog.close();
      restore();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      role={alert ? "alertdialog" : "dialog"}
      aria-label={label}
      aria-modal="true"
      className={alert ? "ui-modal ui-confirm" : "ui-modal"}
      onCancel={event => {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
      onClick={event => {
        event.stopPropagation();
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {before}
      <div className={`ui-modal-panel ${panelClassName}`}>{children}</div>
    </dialog>
  );
}
