"use client";

import { useEffect, useState } from "react";
import { readingMinutes } from "@/lib/labels";

/**
 * "เหลือ 4 นาที" ในแถบบนของหน้าอ่าน
 * คิดจากสัดส่วนเนื้อเรื่องที่ยังไม่พ้นขอบล่างจอ ไม่ใช่ทั้งหน้า (ท้ายหน้ามีปุ่มนำทางกินที่)
 */
export function TimeLeft({ charCount }: { charCount: number }) {
  const [minutes, setMinutes] = useState<number>(() => readingMinutes(charCount));

  useEffect(() => {
    let frame = 0;

    const measure = () => {
      frame = 0;
      const body = document.querySelector(".reading-body")?.getBoundingClientRect();
      if (!body || body.height === 0) return;
      const left = Math.min(1, Math.max(0, (body.bottom - window.innerHeight) / body.height));
      setMinutes(left === 0 ? 0 : readingMinutes(charCount * left));
    };

    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [charCount]);

  return <>{minutes === 0 ? "จบตอนแล้ว" : `เหลือ ${minutes} นาที`}</>;
}
