"use client";

import { useSyncExternalStore } from "react";

/** สวิตช์เลื่อนอัตโนมัติ — เปิดจากแผ่นตั้งค่า (แถบล่าง) แต่ตัวเลื่อนอยู่ในหน้าอ่าน ไม่จำข้ามตอน */
let running = false;
const listeners = new Set<() => void>();

export function setAutoScroll(next: boolean) {
  if (running === next) return;
  running = next;
  for (const listener of listeners) listener();
}

export function useAutoScrollRunning() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => running,
    () => false,
  );
}
