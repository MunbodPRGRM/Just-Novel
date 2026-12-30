import { chapterIdFromFile, chapterOrder } from "./chapter-id";
import { parseChapterBody, type Block } from "./markdown";

/**
 * อ่านข้อความดิบของไฟล์ตอนในเบราว์เซอร์ — ผลต้องตรงกับ lib/content.ts ทุกตัวอักษร
 * (ที่นั่นใช้ gray-matter ซึ่งต้องพึ่ง Buffer ของ node)
 */
function normalize(raw: string) {
  return raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
}

export type ParsedChapter = {
  id: string;
  isExtra: boolean;
  title: string;
  charCount: number;
  blocks: Block[];
};

export function parseChapterText(id: string, raw: string): ParsedChapter {
  let body = normalize(raw);
  let frontTitle: string | undefined;

  const front = body.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  // เส้นคั่น --- ที่บรรทัดแรกหน้าตาเหมือน frontmatter — ต้องมี "คีย์:" ถึงจะนับ
  if (front && /^\w+:/m.test(front[1])) {
    body = body.slice(front[0].length);
    frontTitle = front[1].match(/^title:[ \t]*(.+)$/m)?.[1].trim().replace(/^(["'])(.*)\1$/, "$2");
  }

  const { title, blocks } = parseChapterBody(body);
  return {
    id,
    isExtra: chapterOrder(id).length > 1,
    title: frontTitle || title || `ตอนที่ ${id}`,
    charCount: blocks.reduce((sum, block) => sum + block.text.length, 0),
    blocks,
  };
}

/** id จากชื่อไฟล์ — null ถ้าชื่อไม่ลงท้ายด้วยเลขตอน เช่น "ตอนที่ 10 (1).md" ที่เกิดจากการก๊อปซ้ำ */
export function numberedChapterId(file: string): string | null {
  const id = chapterIdFromFile(file);
  return chapterOrder(id).length > 0 ? id : null;
}

/** ลายนิ้วมือของเนื้อหา (cyrb53) — ใช้ดูว่าตอนใน zip ต่างจากที่มีอยู่ไหม */
export function hashText(raw: string): string {
  const text = normalize(raw);
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
