"use client";

import { useCallback, useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const PRIMARY_BUTTON =
  "min-h-11 w-full rounded-lg border border-accent bg-accent-soft px-4 text-sm text-accent disabled:opacity-40";
export const SECONDARY_BUTTON =
  "min-h-11 w-full rounded-lg border border-border px-4 text-sm text-muted transition-colors hover:text-foreground disabled:opacity-40";

type Props = {
  title: string;
  /** กำลังทำงานอยู่ — ยังปิดไม่ได้ */
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
};

/** แผ่นจากล่างจอพร้อมม่านดำ — portal ไป <body> เพราะปุ่มเปิดอยู่ใน header ที่มี backdrop-blur */
export function BottomSheet({ title, busy = false, onClose, children }: Props) {
  const dismiss = useCallback(() => {
    if (!busy) onClose();
  }, [busy, onClose]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [dismiss]);

  return createPortal(
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/30" onClick={dismiss}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[80vh] w-full max-w-3xl flex-col rounded-t-2xl border border-b-0 border-border bg-surface"
      >
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
          <h2 className="text-sm font-semibold">{title}</h2>
          <button
            type="button"
            onClick={dismiss}
            disabled={busy}
            aria-label="ปิด"
            className="-mr-2 h-11 w-11 rounded-lg text-muted transition-colors hover:text-accent disabled:opacity-40"
          >
            ✕
          </button>
        </div>
        <div className="pb-safe flex flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 pt-4 text-sm">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
