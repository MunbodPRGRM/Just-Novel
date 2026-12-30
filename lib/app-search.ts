"use client";

import { readChapter, type AppNovel } from "./app-data";
import type { Block } from "./markdown";
import { searchSteps, type SearchResult } from "./search-core";

/** อ่านล่วงหน้ากี่ตอนพร้อมกัน */
const AHEAD = 24;

/**
 * ค้นหาในแอป — ไล่อ่านทีละตอนจากในเครื่อง หยุดกลางทางได้ด้วย `signal`
 * `onProgress` ได้สัดส่วน 0-1 ของตอนที่ค้นไปแล้ว
 */
export async function searchApp(
  query: string,
  novels: AppNovel[],
  signal: AbortSignal,
  onProgress: (ratio: number) => void,
): Promise<SearchResult> {
  const queue = novels.flatMap(({ slug, chapters }) => chapters.map(({ id }) => ({ slug, id })));
  const reading: Promise<Block[]>[] = [];
  // ตอนที่อ่านไม่ได้ข้ามไป ดีกว่าล้มทั้งการค้น
  const read = (at: number) =>
    readChapter(queue[at].slug, queue[at].id).catch((error): Block[] => {
      console.error(error);
      return [];
    });

  const steps = searchSteps(query, novels);
  let step = steps.next();
  // searchSteps ขอตอนเรียงตามลำดับเดียวกับ queue
  for (let at = 0; !step.done; at += 1) {
    while (reading.length < Math.min(queue.length, at + AHEAD)) reading.push(read(reading.length));
    const blocks = await reading[at];
    signal.throwIfAborted();
    // ปล่อยเนื้อหาที่ค้นแล้วคืนหน่วยความจำ
    delete reading[at];
    if (at % 40 === 0) onProgress(at / queue.length);
    step = steps.next(blocks);
  }
  return step.value;
}
