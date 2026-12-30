import type { ChapterSummary, NovelMeta } from "./content";
import type { Block } from "./markdown";

/**
 * ตรรกะค้นหาเนื้อหา ใช้ร่วมกันทั้งเว็บ (lib/search.ts อ่าน .md ฝั่ง server)
 * และแอป (lib/app-search.ts อ่านจากในเครื่อง)
 *
 * ยังไม่มี search index: กวาดข้อความตรงๆ ทุกครั้งที่ค้น เพราะนิยายมีไม่กี่เรื่อง
 * (ดู trade-off ใน CLAUDE.md) — ถ้าช้าเมื่อไหร่ค่อยทำ index ทีหลัง
 *
 * ภาษาไทยไม่มีช่องว่างระหว่างคำ จึงจับแบบ "สตริงย่อย" ทั้งวลี ไม่ตัดคำ
 * และไม่แยกคำค้นเป็นหลายเทอม — พิมพ์อะไรไปก็หาสิ่งนั้นตรงๆ คาดเดาผลง่ายกว่า
 */

/** จำนวนจุดที่หยุดกวาดต่อ — กันหน้าค้นหายาวเกินเวลาพิมพ์คำที่เจอทุกย่อหน้า */
const MAX_MATCHES = 300;
/** แสดงกี่จุดต่อหนึ่งตอน ที่เหลือบอกเป็นจำนวน */
const SNIPPETS_PER_CHAPTER = 3;
/** ความยาวบริบทหน้า/หลังคำที่เจอในตัวอย่างข้อความ */
const CONTEXT_BEFORE = 40;
const CONTEXT_AFTER = 90;

export type Snippet = {
  key: string;
  /** index ของย่อหน้า — ใช้ทำลิงก์ #block-N ไปยังจุดที่เจอ */
  block: number;
  before: string;
  match: string;
  after: string;
};

export type ChapterHit = {
  id: string;
  title: string;
  /** คำค้นอยู่ในชื่อตอน (ไม่ใช่แค่ในเนื้อหา) */
  titleMatch: boolean;
  snippets: Snippet[];
  /** จำนวนจุดที่เจอทั้งตอน (อาจมากกว่าจำนวน snippets) */
  total: number;
};

export type NovelHit = {
  slug: string;
  title: string;
  cover?: string;
  /** คำค้นอยู่ในข้อมูลของเรื่อง (ชื่อเรื่อง/ชื่อรอง/คำโปรย/แท็ก) */
  metaMatch: boolean;
  chapters: ChapterHit[];
  total: number;
};

export type SearchResult = {
  /** คำค้นหลังตัดช่องว่างส่วนเกิน — ใช้แสดงกลับในหน้าผลลัพธ์ */
  query: string;
  novels: NovelHit[];
  total: number;
  /** ชนเพดาน MAX_MATCHES แล้ว ผลที่แสดงยังไม่ครบ */
  truncated: boolean;
};

const EMPTY: SearchResult = { query: "", novels: [], total: 0, truncated: false };

/**
 * ตัวพิมพ์เล็กเพื่อค้นแบบไม่สนตัวพิมพ์
 * อักษรบางตัว (เช่น İ) ยาวขึ้นเมื่อ toLowerCase จนตำแหน่งเพี้ยน — เจอกรณีนั้นใช้ข้อความเดิม
 */
function foldCase(raw: string): string {
  // กล่อง/ตารางคั่นบรรทัดกับช่องด้วย \n \t — มองเป็นช่องว่าง (ความยาวเท่าเดิม)
  const text = raw.replace(/[\n\t]/g, " ");
  const lowered = text.toLowerCase();
  return lowered.length === text.length ? lowered : text;
}

/** ตำแหน่งทุกจุดที่เจอคำค้นในข้อความหนึ่งก้อน */
function findAll(haystack: string, needle: string): number[] {
  const found: number[] = [];
  let at = haystack.indexOf(needle);
  while (at !== -1) {
    found.push(at);
    at = haystack.indexOf(needle, at + needle.length);
  }
  return found;
}

function toSnippet(text: string, block: number, at: number, length: number): Snippet {
  let start = Math.max(0, at - CONTEXT_BEFORE);
  let end = Math.min(text.length, at + length + CONTEXT_AFTER);
  // อย่าตัดกลางสระ/วรรณยุกต์ที่เกาะตัวหน้า ไม่งั้นขึ้นเป็นกล่องเปล่า
  while (start < at && /\p{M}/u.test(text[start])) start += 1;
  while (end < text.length && /\p{M}/u.test(text[end])) end += 1;

  return {
    key: `${block}-${at}`,
    block,
    before: (start > 0 ? "…" : "") + text.slice(start, at),
    match: text.slice(at, at + length),
    after: text.slice(at + length, end) + (end < text.length ? "…" : ""),
  };
}

/** ข้อมูลเท่าที่ต้องใช้ค้น — เนื้อหาขอทีหลังทีละตอน */
export type SearchNovel = Pick<
  NovelMeta,
  "slug" | "title" | "subtitle" | "synopsis" | "tags" | "cover"
> & { chapters: Pick<ChapterSummary, "id" | "title">[] };

export type ChapterRef = { slug: string; id: string };

export function normalizeQuery(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

/**
 * ค้นทุกเรื่องที่ส่งมา คืนผลจัดกลุ่มเป็น เรื่อง → ตอน → จุดที่เจอ เรียงตามลำดับตอนในสารบัญ
 *
 * เป็น generator เพราะเว็บอ่านเนื้อหาแบบ sync แต่แอปต้องรอ — ขอทีละตอน (yield)
 * แล้วคนเรียกส่งเนื้อหากลับเข้ามา
 */
export function* searchSteps(
  rawQuery: string,
  novels: SearchNovel[],
): Generator<ChapterRef, SearchResult, Block[]> {
  const query = normalizeQuery(rawQuery);
  if (query.length === 0) return EMPTY;

  const needle = foldCase(query);
  const hits: NovelHit[] = [];
  let total = 0;
  let truncated = false;

  for (const novel of novels) {
    if (total >= MAX_MATCHES) {
      truncated = true;
      break;
    }

    const meta = [novel.title, novel.subtitle, novel.synopsis, ...novel.tags]
      .filter(Boolean)
      .join(" ");

    const chapters: ChapterHit[] = [];
    let novelTotal = 0;

    for (const chapter of novel.chapters) {
      if (total >= MAX_MATCHES) {
        truncated = true;
        break;
      }

      const titleMatch = foldCase(chapter.title).includes(needle);
      const snippets: Snippet[] = [];
      let chapterTotal = 0;

      const blocks = yield { slug: novel.slug, id: chapter.id };
      for (const block of blocks) {
        if (block.text.length === 0) continue;

        for (const at of findAll(foldCase(block.text), needle)) {
          chapterTotal += 1;
          if (snippets.length < SNIPPETS_PER_CHAPTER) {
            snippets.push(toSnippet(block.text, block.index, at, query.length));
          }
        }
      }

      if (chapterTotal === 0 && !titleMatch) continue;

      total += chapterTotal;
      novelTotal += chapterTotal;
      chapters.push({
        id: chapter.id,
        title: chapter.title,
        titleMatch,
        snippets,
        total: chapterTotal,
      });
    }

    const metaMatch = foldCase(meta).includes(needle);
    if (chapters.length === 0 && !metaMatch) continue;

    hits.push({
      slug: novel.slug,
      title: novel.title,
      cover: novel.cover,
      metaMatch,
      chapters,
      total: novelTotal,
    });
  }

  return { query, novels: hits, total, truncated };
}
