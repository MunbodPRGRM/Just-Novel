"use client";

import type { NovelMeta } from "./content";

/**
 * ที่เก็บนิยายที่นำเข้าในแอป (IndexedDB) — localStorage เล็กเกินไปสำหรับเนื้อหา
 * เก็บเนื้อหาเป็น .md ดิบ แล้วแปลงตอนเปิดอ่าน — แอปรุ่นใหม่ที่ปรับตัวแปลงจะได้มีผลกับตอนเก่าด้วย
 */
export type ImportedNovel = { slug: string; meta: Partial<NovelMeta>; cover?: Blob; at: number };

export type ImportedChapter = {
  slug: string;
  id: string;
  isExtra: boolean;
  title: string;
  charCount: number;
  hash: string;
  /** เวลาที่นำเข้า — เก่ากว่าตัวแอปแปลว่าเนื้อหาในแอปใหม่กว่า */
  at: number;
};

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("jn-import", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("novels", { keyPath: "slug" });
      request.result.createObjectStore("chapters", { keyPath: ["slug", "id"] });
      request.result.createObjectStore("texts");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    opening = null;
    throw error;
  });
  return opening;
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function finished(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function readImported() {
  const transaction = (await open()).transaction(["novels", "chapters"]);
  const [novels, chapters] = await Promise.all([
    result<ImportedNovel[]>(transaction.objectStore("novels").getAll()),
    result<ImportedChapter[]>(transaction.objectStore("chapters").getAll()),
  ]);
  return { novels, chapters };
}

export async function readImportedText(slug: string, id: string) {
  const store = (await open()).transaction("texts").objectStore("texts");
  return result<string | undefined>(store.get([slug, id]));
}

/** เขียนทั้งหมดใน transaction เดียว — พื้นที่เต็มหรือแอปถูกปิดกลางคัน จะไม่เหลือครึ่งๆ กลางๆ */
export async function writeImported(
  novels: ImportedNovel[],
  chapters: { chapter: ImportedChapter; text: string }[],
) {
  const transaction = (await open()).transaction(["novels", "chapters", "texts"], "readwrite");
  const done = finished(transaction);
  for (const novel of novels) transaction.objectStore("novels").put(novel);
  for (const { chapter, text } of chapters) {
    transaction.objectStore("chapters").put(chapter);
    transaction.objectStore("texts").put(text, [chapter.slug, chapter.id]);
  }
  await done;
}

export async function clearImported() {
  const names = ["novels", "chapters", "texts"];
  const transaction = (await open()).transaction(names, "readwrite");
  const done = finished(transaction);
  for (const name of names) transaction.objectStore(name).clear();
  await done;
}
