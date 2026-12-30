import type { Metadata } from "next";
import { SearchView } from "@/components/views/search-view";
import { getAllNovels } from "@/lib/content";
import { searchContent } from "@/lib/search";

export const metadata: Metadata = { title: "ค้นหา" };

type Props = {
  searchParams: { q?: string | string[]; novel?: string | string[] };
};

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/**
 * ค้นหาเนื้อหาข้ามตอน/ข้ามเรื่อง
 *
 * เป็นหน้าเดียวของเว็บที่เรนเดอร์ตอน request (หน้าอื่น static หมด) เพราะคำค้น
 * อยู่ใน URL — ฟอร์มเป็น GET ธรรมดา ผลลัพธ์จึงแชร์/บุ๊กมาร์ก/กดย้อนกลับได้
 * ตัว route นี้ต้องอ่านโฟลเดอร์ content/ ตอนรัน จึง pin ไว้ใน next.config.mjs
 */
export default function SearchPage({ searchParams }: Props) {
  const novels = getAllNovels().map(({ slug, title }) => ({ slug, title }));
  const requested = first(searchParams.novel);
  const scope = novels.find((novel) => novel.slug === requested) ?? null;
  const result = searchContent(first(searchParams.q), scope?.slug);

  return <SearchView novels={novels} scope={scope} query={result.query} result={result} />;
}
