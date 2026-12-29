"use client";

import { useEffect, useState } from "react";

/** เลื่อนลงมาเกินกี่หน้าจอถึงโผล่ */
const SHOW_AFTER_SCREENS = 1.5;

/** ปุ่มลอยมุมขวาล่าง — หน้าเรื่อง, หน้าค้นหา และหน้าอ่าน (ซ่อน/แสดงพร้อมแถบ) */
export function ScrollTopButton({ reader, onPress }: { reader?: boolean; onPress?: () => void }) {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const check = () => setShown(window.scrollY > window.innerHeight * SHOW_AFTER_SCREENS);
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, []);

  if (!shown) return null;

  return (
    <button
      type="button"
      data-reader-ui
      data-chrome-float={reader ? "" : undefined}
      onClick={() => {
        onPress?.();
        // กระโดดทันที — ตอนยาวหลายหมื่นพิกเซล เลื่อนแบบนุ่มนวลแล้วลายตา
        window.scrollTo(0, 0);
      }}
      aria-label="ขึ้นบนสุด"
      className={`fixed right-4 z-10 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-surface text-muted shadow-lg transition-colors hover:border-accent hover:text-accent ${
        reader ? "bottom-[calc(4.25rem+env(safe-area-inset-bottom))]" : "bottom-safe"
      }`}
    >
      <svg
        viewBox="0 0 20 20"
        aria-hidden="true"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M10 16V4M5 9l5-5 5 5" />
      </svg>
    </button>
  );
}
