"use client";

import { chapterOrder, compareChapterOrder } from "./chapter-id";
import { parseChapterText } from "./chapter-text";
import type { ChapterSummary, Novel } from "./content";
import { readImported, readImportedText, type ImportedChapter } from "./import-db";
import type { Block } from "./markdown";

/**
 * แหล่งเนื้อหาของแอป = ไฟล์ JSON ที่มากับแอป (scripts/content-json.cjs) + ตอนที่นำเข้าเอง (lib/import-db.ts)
 * ตอนเดียวกันมีทั้งสองที่ ใช้อันที่ใหม่กว่า
 * (เว็บไม่ใช้ไฟล์นี้ เว็บอ่าน .md ฝั่ง server ผ่าน lib/content.ts)
 */
export type AppChapter = Omit<ChapterSummary, "file"> & { file: string; hash: string };
export type AppNovel = Omit<Novel, "chapters"> & { chapters: AppChapter[] };

type Bundle = { builtAt: number; novels: AppNovel[] };

async function readJson<T>(path: string): Promise<T> {
  const response = await fetch(path);
  // ตัวเสิร์ฟไฟล์ของ Capacitor คืน index.html แทน 404 ได้ — เช็กทั้งสองอย่าง
  if (!response.ok || response.headers.get("content-type")?.includes("html")) {
    throw new Error(`ไม่พบไฟล์ ${path}`);
  }
  return (await response.json()) as T;
}

let bundle: Bundle | null = null;
let novels: AppNovel[] | null = null;
/** ตอนที่ต้องอ่านจากที่นำเข้า ไม่ใช่จากไฟล์ในแอป */
let imported = new Set<string>();

/** สารบัญทุกเรื่อง — โหลดครั้งเดียวแล้วจำไว้ตลอดที่แอปเปิดอยู่ */
export function peekNovels() {
  return novels;
}

export async function loadNovels(): Promise<AppNovel[]> {
  return novels ?? reloadNovels();
}

/** รวมสารบัญใหม่ — เรียกหลังนำเข้าหรือลบตอนที่นำเข้า */
export async function reloadNovels(): Promise<AppNovel[]> {
  bundle ??= await readJson<Bundle>("/data/novels.json");
  const { builtAt } = bundle;
  const extra = await readImported().catch((error) => {
    // เปิดที่เก็บไม่ได้ก็ยังอ่านเรื่องที่มากับแอปได้
    console.error(error);
    return { novels: [], chapters: [] };
  });

  const merged = new Map(bundle.novels.map((novel) => [novel.slug, novel]));
  for (const { slug, meta, cover, at } of extra.novels) {
    const base = merged.get(slug);
    if (base && at < builtAt) continue;
    merged.set(slug, {
      title: slug,
      status: "ongoing",
      tags: [],
      chapters: [],
      ...base,
      ...meta,
      slug,
      cover: cover ? URL.createObjectURL(cover) : base?.cover,
    });
  }

  const nextImported = new Set<string>();
  const bySlug = new Map<string, ImportedChapter[]>();
  for (const chapter of extra.chapters) {
    bySlug.set(chapter.slug, [...(bySlug.get(chapter.slug) ?? []), chapter]);
  }
  bySlug.forEach((list, slug) => {
    const novel = merged.get(slug);
    if (!novel) return;
    const chapters = new Map(novel.chapters.map((chapter) => [chapter.id, chapter]));
    for (const { id, isExtra, title, charCount, hash, at } of list) {
      if (chapters.has(id) && at < builtAt) continue;
      chapters.set(id, { id, isExtra, title, charCount, hash, file: "" });
      nextImported.add(chapterKey(slug, id));
    }
    merged.set(slug, {
      ...novel,
      chapters: Array.from(chapters.values()).sort((a, b) =>
        compareChapterOrder(chapterOrder(a.id), chapterOrder(b.id)),
      ),
    });
  });

  imported = nextImported;
  chapterCache.clear();
  novels = Array.from(merged.values()).sort((a, b) => (a.slug < b.slug ? -1 : 1));
  return novels;
}

/** ตอนที่เพิ่งเปิด — พอสำหรับสลับไปมาและโหลดตอนถัดไปรอไว้ */
const CACHE_SIZE = 6;
const chapterCache = new Map<string, Block[]>();
const chapterKey = (slug: string, id: string) => `${slug}/${id}`;

export function peekChapter(slug: string, id: string) {
  return chapterCache.get(chapterKey(slug, id)) ?? null;
}

/** อ่านจากเครื่องตรงๆ ไม่ผ่านที่จำ — การค้นหาอ่านทุกตอน ไม่ควรไล่ตอนที่เพิ่งเปิดออกไป */
export async function readChapter(slug: string, id: string): Promise<Block[]> {
  const key = chapterKey(slug, id);
  if (!imported.has(key)) return readJson<Block[]>(`/data/${slug}/${id}.json`);
  const text = await readImportedText(slug, id);
  if (text === undefined) throw new Error(`ไม่พบตอนที่นำเข้า ${key}`);
  return parseChapterText(id, text).blocks;
}

export async function loadChapter(slug: string, id: string): Promise<Block[]> {
  const key = chapterKey(slug, id);
  const saved = chapterCache.get(key);
  if (saved) return saved;

  const blocks = await readChapter(slug, id);
  chapterCache.set(key, blocks);
  // Map เรียงตามลำดับที่ใส่ ตัวแรกจึงเก่าสุด
  while (chapterCache.size > CACHE_SIZE) chapterCache.delete(chapterCache.keys().next().value!);
  return blocks;
}
