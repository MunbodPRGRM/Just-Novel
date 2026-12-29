"use client";

import { useEffect } from "react";
import { prefsStore } from "@/lib/prefs";
import { useLocalStore } from "@/lib/storage";

/** ไม่แตะ/ไม่เลื่อนนานเท่านี้ = น่าจะวางเครื่องไว้หรือหลับไปแล้ว ปล่อยให้จอดับตามปกติ */
const IDLE_MS = 10 * 60 * 1000;

/**
 * กันจอดับระหว่างอยู่หน้าอ่าน (Screen Wake Lock API — ใช้ได้เฉพาะ HTTPS/localhost)
 * เบราว์เซอร์ปลดล็อกให้เองทุกครั้งที่สลับแอป จึงต้องขอใหม่ตอนกลับมา
 */
export function KeepAwake() {
  const { keepAwake } = useLocalStore(prefsStore);

  useEffect(() => {
    if (!keepAwake || !("wakeLock" in navigator)) return;

    let lock: WakeLockSentinel | null = null;
    let requesting = false;
    let stopped = false;
    let timer = 0;

    const release = () => {
      void lock?.release().catch(() => {});
      lock = null;
    };

    const acquire = async () => {
      if (requesting || stopped || document.hidden || (lock && !lock.released)) return;
      requesting = true;
      try {
        const next = await navigator.wakeLock.request("screen");
        // ระหว่างรออาจออกจากหน้าหรือปิดตัวเลือกไปแล้ว
        if (stopped) void next.release().catch(() => {});
        else lock = next;
      } catch {
        // แบตต่ำ/โหมดประหยัดพลังงานขอไม่ได้ — จอดับตามปกติ ไม่ต้องแจ้ง
      } finally {
        requesting = false;
      }
    };

    const onActivity = () => {
      if (document.hidden) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(release, IDLE_MS);
      void acquire();
    };

    onActivity();
    document.addEventListener("visibilitychange", onActivity);
    document.addEventListener("pointerdown", onActivity);
    window.addEventListener("scroll", onActivity, { passive: true });

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onActivity);
      document.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("scroll", onActivity);
      release();
    };
  }, [keepAwake]);

  return null;
}
