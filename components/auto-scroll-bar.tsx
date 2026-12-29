"use client";

import { useEffect } from "react";
import { Icon } from "@/components/icon";
import { setAutoScroll } from "@/lib/auto-scroll";
import { AUTO_SCROLL_SPEED, prefsStore, setPrefs } from "@/lib/prefs";
import { setChromeHidden } from "@/lib/reader-chrome";
import { useLocalStore } from "@/lib/storage";

/** px ต่อวินาที ต่อหนึ่งระดับความเร็ว — อ่านไทยปกติอยู่ราวระดับ 2-3 */
const PX_PER_LEVEL = 4;

/** ตัวเลื่อนอัตโนมัติ + แถบปรับความเร็ว — mount อยู่ = กำลังเลื่อน */
export function AutoScrollBar() {
  const { autoScrollSpeed: speed } = useLocalStore(prefsStore);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    // เก็บตำแหน่งเอง เพราะบางเบราว์เซอร์ปัดเศษ scrollY ทิ้ง เลื่อนช้าๆ แล้วจะไม่ขยับ
    let position = window.scrollY;

    const step = (now: number) => {
      const elapsed = Math.min(100, now - last);
      last = now;
      if (Math.abs(window.scrollY - position) > 2) position = window.scrollY;
      position += (speed * PX_PER_LEVEL * elapsed) / 1000;
      window.scrollTo(0, position);

      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (position >= max) setAutoScroll(false);
      else frame = window.requestAnimationFrame(step);
    };

    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
  }, [speed]);

  useEffect(() => {
    setChromeHidden(true);

    const stop = () => setAutoScroll(false);
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest("[data-auto-scroll]")) return;
      stop();

      // แตะครั้งนี้มีไว้หยุด — ไม่ให้ click ที่ตามมาไปสลับแถบ/เลื่อนหน้า/เปิดโน้ตต่อ
      if (!target.closest(".reading-body")) return;
      const swallow = (click: MouseEvent) => {
        click.stopPropagation();
        click.preventDefault();
      };
      document.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => document.removeEventListener("click", swallow, true), 600);
    };
    const onVisibility = () => {
      if (document.hidden) stop();
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("wheel", stop, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("wheel", stop);
    };
  }, []);

  const button =
    "h-11 w-11 shrink-0 rounded-full text-muted transition-colors hover:text-accent disabled:opacity-40";

  return (
    <div
      data-reader-ui
      data-auto-scroll
      className="reader-float-bottom fixed inset-x-0 z-30 mx-auto flex w-max items-center rounded-full border border-border bg-surface p-1 shadow-lg"
    >
      <button
        type="button"
        aria-label="ช้าลง"
        disabled={speed <= AUTO_SCROLL_SPEED.min}
        onClick={() => setPrefs({ autoScrollSpeed: speed - 1 })}
        className={button}
      >
        −
      </button>
      <span aria-live="polite" className="min-w-16 text-center text-xs tabular-nums text-muted">
        ความเร็ว {speed}
      </span>
      <button
        type="button"
        aria-label="เร็วขึ้น"
        disabled={speed >= AUTO_SCROLL_SPEED.max}
        onClick={() => setPrefs({ autoScrollSpeed: speed + 1 })}
        className={button}
      >
        +
      </button>
      <button
        type="button"
        onClick={() => setAutoScroll(false)}
        aria-label="หยุดเลื่อน"
        title="หยุดเลื่อน"
        className="ml-1 flex h-11 w-11 items-center justify-center rounded-full bg-accent-soft text-accent"
      >
        <Icon name="stop" className="h-4 w-4" />
      </button>
    </div>
  );
}
