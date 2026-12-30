"use client";

import { unzipSync } from "fflate";
import type { AppNovel } from "./app-data";
import { hashText, numberedChapterId, parseChapterText } from "./chapter-text";
import type { NovelMeta, NovelStatus } from "./content";
import {
  readImported,
  writeImported,
  type ImportedChapter,
  type ImportedNovel,
} from "./import-db";

/**
 * อ่าน zip นิยาย — หนึ่งโฟลเดอร์ต่อหนึ่งเรื่อง ชื่อโฟลเดอร์คือ slug:
 *   <slug>/ตอนที่ N.md   <slug>/novel.json   <slug>/ปก.jpg (หรือ covers/<slug>/ปก.jpg)
 * ใช้แค่โฟลเดอร์ชั้นในสุด จึงบีบทั้ง content/ หรือโฟลเดอร์เรื่องเดียวก็ได้
 */
export type ZipGroup = {
  folder: string;
  /** เรื่องปลายทาง — null = ไม่รู้ว่าเป็นของเรื่องไหน ต้องให้ผู้ใช้เลือก */
  slug: string | null;
  meta?: Partial<NovelMeta>;
  cover?: Blob;
  chapters: { id: string; text: string }[];
};

export type ZipContent = { groups: ZipGroup[]; skipped: string[] };

const IMAGE_TYPE: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

const extensionOf = (name: string) => name.split(".").pop()!.toLowerCase();

export async function readZip(file: File, novels: AppNovel[]): Promise<ZipContent> {
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: ({ name }) =>
      !/(^|[\\/])(__MACOSX|\.)/.test(name) && /\.(md|json|jpe?g|png|webp)$/i.test(name),
  });

  const known = new Set(novels.map((novel) => novel.slug));
  const folders = new Map<string, { file: string; data: Uint8Array }[]>();
  for (const [path, data] of Object.entries(entries)) {
    const parts = path.split(/[\\/]/);
    const name = parts.pop()!;
    const folder = parts.pop() ?? "";
    folders.set(folder, [...(folders.get(folder) ?? []), { file: name, data }]);
  }

  const groups: ZipGroup[] = [];
  const skipped: string[] = [];

  folders.forEach((files, folder) => {
    const chapters = new Map<string, string>();
    const images = new Map<string, Blob>();
    let meta: Partial<NovelMeta> | undefined;

    for (const { file: name, data } of files) {
      const label = folder ? `${folder}/${name}` : name;
      const extension = extensionOf(name);
      if (IMAGE_TYPE[extension]) {
        // สำเนาใหม่ — data เป็นแค่ช่วงหนึ่งของบัฟเฟอร์ใหญ่
        images.set(name, new Blob([data.slice()], { type: IMAGE_TYPE[extension] }));
        continue;
      }
      if (extension === "json" && name !== "novel.json") continue;

      let text: string;
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(data);
      } catch {
        skipped.push(`${label} (ไม่ใช่ UTF-8)`);
        continue;
      }

      if (name === "novel.json") {
        meta = readMeta(text);
        if (!meta) skipped.push(`${label} (อ่านไม่ได้)`);
        continue;
      }
      const id = numberedChapterId(name);
      if (id === null) skipped.push(`${label} (ชื่อไม่ลงท้ายด้วยเลขตอน)`);
      else if (text.trim() === "") skipped.push(`${label} (ไฟล์ว่าง)`);
      else if (chapters.has(id)) skipped.push(`${label} (เลขตอนซ้ำ)`);
      else chapters.set(id, text);
    }

    const slug = folder && (known.has(folder) || meta) ? folder : null;
    const coverName = meta?.cover?.split("/").pop() ?? "";
    const cover = images.get(coverName) ?? Array.from(images.values())[0];
    // รูปที่ไม่รู้ว่าเป็นของเรื่องไหน ใช้ไม่ได้ — เก็บไว้ก่อนเผื่อเนื้อหาอยู่อีกโฟลเดอร์
    groups.push({
      folder,
      slug,
      meta,
      cover,
      chapters: Array.from(chapters, ([id, text]) => ({ id, text })),
    });
  });

  return {
    groups: groups.filter((group) => group.slug !== null || group.chapters.length > 0),
    skipped,
  };
}

function readMeta(text: string): Partial<NovelMeta> | undefined {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    return undefined;
  }
  if (typeof data !== "object" || data === null) return undefined;

  const raw = data as Record<string, unknown>;
  const string = (key: string) => {
    const value = raw[key];
    return typeof value === "string" ? value.trim() || undefined : undefined;
  };
  const statuses: NovelStatus[] = ["ongoing", "completed", "hiatus"];
  const meta: Partial<NovelMeta> = {
    subtitle: string("subtitle"),
    author: string("author"),
    translator: string("translator"),
    synopsis: string("synopsis"),
    status: statuses.find((status) => status === raw.status) ?? "ongoing",
    tags: Array.isArray(raw.tags) ? raw.tags.filter((tag) => typeof tag === "string") : [],
    cover: string("cover"),
  };
  const title = string("title");
  if (title) meta.title = title;
  return meta;
}

export type ImportPlan = {
  novels: ImportedNovel[];
  chapters: { chapter: ImportedChapter; text: string }[];
  /** สรุปต่อเรื่องไว้ให้ดูก่อนกดยืนยัน */
  summary: { slug: string; title: string; isNew: boolean; added: number; updated: number; same: number }[];
};

/** เทียบกับที่มีอยู่ เหลือเฉพาะตอนใหม่กับตอนที่เนื้อหาเปลี่ยน — `targets` คือ slug ที่ผู้ใช้เลือกให้ */
export async function planImport(
  groups: ZipGroup[],
  novels: AppNovel[],
  targets: Record<string, string>,
): Promise<ImportPlan> {
  const at = Date.now();
  const saved = new Map((await readImported()).novels.map((novel) => [novel.slug, novel]));
  const plan: ImportPlan = { novels: [], chapters: [], summary: [] };

  for (const group of groups) {
    const slug = group.slug ?? targets[group.folder];
    if (!slug) continue;
    const novel = novels.find((item) => item.slug === slug);
    const current = new Map(novel?.chapters.map((chapter) => [chapter.id, chapter.hash]));

    let row = plan.summary.find((item) => item.slug === slug);
    if (!row) {
      const title = group.meta?.title ?? novel?.title ?? slug;
      row = { slug, title, isNew: !novel, added: 0, updated: 0, same: 0 };
      plan.summary.push(row);
    }

    if (group.meta || group.cover) {
      // หลายโฟลเดอร์ชี้เรื่องเดียวกันได้ (content/x กับ covers/x) — ต่อเติมอันเดิม ไม่ทับ
      const planned = plan.novels.find((item) => item.slug === slug);
      const before = planned ?? saved.get(slug);
      const record: ImportedNovel = {
        slug,
        meta: group.meta ?? before?.meta ?? {},
        cover: group.cover ?? before?.cover,
        at,
      };
      if (planned) Object.assign(planned, record);
      else plan.novels.push(record);
    }

    for (const { id, text } of group.chapters) {
      const hash = hashText(text);
      if (current.get(id) === hash) {
        row.same += 1;
        continue;
      }
      if (current.has(id)) row.updated += 1;
      else row.added += 1;
      const { isExtra, title, charCount } = parseChapterText(id, text);
      plan.chapters.push({ chapter: { slug, id, isExtra, title, charCount, hash, at }, text });
    }
  }
  return plan;
}

export async function saveImport(plan: ImportPlan) {
  await writeImported(plan.novels, plan.chapters);
}
