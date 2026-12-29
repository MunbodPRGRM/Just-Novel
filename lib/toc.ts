"use client";

import { createLocalStore } from "./storage";
import { TOC_KEY } from "./storage-keys";

/** มุมมองสารบัญที่เลือกไว้ — ใช้ร่วมกันทุกเรื่อง จำไว้ข้ามหน้า */
export type TocView = { newestFirst: boolean; unreadOnly: boolean };

const DEFAULT_VIEW: TocView = { newestFirst: false, unreadOnly: false };

export const tocStore = createLocalStore<TocView>(TOC_KEY, DEFAULT_VIEW, (raw) => {
  if (typeof raw !== "object" || raw === null) return DEFAULT_VIEW;
  const data = raw as Partial<TocView>;
  return { newestFirst: data.newestFirst === true, unreadOnly: data.unreadOnly === true };
});

export function setTocView(patch: Partial<TocView>) {
  tocStore.set((prev) => ({ ...prev, ...patch }));
}
