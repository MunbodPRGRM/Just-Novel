"use client";

import { useId, type ReactNode } from "react";

/** หนึ่งช่วงตอนในสารบัญ (accordion) — ใช้ทั้งหน้าเรื่องและแผ่นเลือกตอนในหน้าอ่าน */
export function ChapterGroupSection({
  label,
  doneCount,
  total,
  newCount = 0,
  open,
  onToggle,
  children,
}: {
  label: string;
  doneCount: number;
  total: number;
  /** จำนวนตอนใหม่ในช่วง — ให้เห็นได้แม้ช่วงนั้นพับอยู่ */
  newCount?: number;
  open: boolean;
  onToggle: () => void;
  /** รายการตอน — เรนเดอร์เฉพาะตอนกางอยู่ */
  children: ReactNode;
}) {
  const listId = useId();

  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        className="flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent-soft sm:px-5"
      >
        <svg
          viewBox="0 0 20 20"
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-muted transition-transform motion-reduce:transition-none ${
            open ? "rotate-90" : ""
          }`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M7 4l6 6-6 6" />
        </svg>
        <span className="min-w-0 flex-1 text-sm font-semibold tabular-nums">
          {label}
          {newCount > 0 ? (
            <span className="ml-2 inline-block rounded-full bg-accent px-2 py-0.5 align-middle text-[11px] font-normal leading-none text-background">
              ใหม่ {newCount}
            </span>
          ) : null}
        </span>
        <span className="shrink-0 text-xs tabular-nums text-muted">
          {doneCount === total
            ? "อ่านครบแล้ว"
            : doneCount > 0
              ? `อ่านแล้ว ${doneCount}/${total}`
              : `${total} ตอน`}
        </span>
      </button>

      {open ? (
        <ol id={listId} className="divide-y divide-border border-t border-border">
          {children}
        </ol>
      ) : null}
    </li>
  );
}
