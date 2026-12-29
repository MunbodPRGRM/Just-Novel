"use client";

import { createLocalStore } from "./storage";
import { SEEN_KEY } from "./storage-keys";

/**
 * ตอนที่เบราว์เซอร์นี้เคยเห็นในสารบัญแล้ว — ไว้ติดป้าย "ใหม่" ให้ตอนที่เพิ่มมาทีหลัง
 *
 * ไฟล์ .md ไม่มีวันที่ และวันที่ของไฟล์บน Vercel คือวัน deploy ไม่ใช่วันเพิ่มตอน
 * จึงเทียบกับครั้งก่อนที่เปิดหน้าเรื่องแทน เปิดครั้งแรกสุดถือว่าเห็นทุกตอนแล้ว
 */
type SeenNovel = {
  known: string[];
  /** id ตอน → เวลาที่เห็นครั้งแรก */
  fresh: Record<string, number>;
};
export type SeenMap = Record<string, SeenNovel>;

const FRESH_MS = 7 * 24 * 60 * 60 * 1000;
const EMPTY: SeenMap = {};

export const seenStore = createLocalStore<SeenMap>(SEEN_KEY, EMPTY, (raw) => {
  if (typeof raw !== "object" || raw === null) return EMPTY;
  const map: SeenMap = {};

  for (const [slug, value] of Object.entries(raw as Record<string, unknown>)) {
    const novel = value as Partial<SeenNovel> | null;
    if (!novel || !Array.isArray(novel.known)) continue;
    map[slug] = {
      known: novel.known.filter((id): id is string => typeof id === "string"),
      fresh: Object.fromEntries(
        Object.entries(novel.fresh ?? {}).filter(([, at]) => typeof at === "number"),
      ),
    };
  }
  return map;
});

/** เรียกตอนเปิดหน้าเรื่อง — จดตอนที่เพิ่งเห็นครั้งแรก และทิ้งป้ายที่หมดอายุ */
export function recordChapters(novelSlug: string, ids: string[]) {
  seenStore.set((prev) => {
    const novel = prev[novelSlug];
    if (!novel) return { ...prev, [novelSlug]: { known: ids, fresh: {} } };

    const known = new Set(novel.known);
    const added = ids.filter((id) => !known.has(id));
    const now = Date.now();
    const alive = Object.entries(novel.fresh).filter(([, at]) => now - at < FRESH_MS);
    if (added.length === 0 && alive.length === Object.keys(novel.fresh).length) return prev;

    return {
      ...prev,
      [novelSlug]: {
        known: [...novel.known, ...added],
        fresh: Object.fromEntries([...alive, ...added.map((id) => [id, now] as const)]),
      },
    };
  });
}
