import { getAllNovels, getChapter } from "./content";
import { searchSteps, type SearchResult } from "./search-core";

/** ค้นหาฝั่งเว็บ — ทำงานฝั่ง server เท่านั้น (อ่านไฟล์ .md ตอน request) */
export function searchContent(query: string, novelSlug?: string): SearchResult {
  const novels = getAllNovels().filter(
    (novel) => novelSlug === undefined || novel.slug === novelSlug,
  );
  const steps = searchSteps(query, novels);
  let step = steps.next();
  while (!step.done) {
    const { slug, id } = step.value;
    step = steps.next(getChapter(slug, id)?.blocks ?? []);
  }
  return step.value;
}
