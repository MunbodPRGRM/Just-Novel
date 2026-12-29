import { chapterOrder } from "./chapter-id";

/** จำนวนตอนต่อหนึ่งช่วงในสารบัญแบบพับได้ */
const GROUP_SIZE = 50;

export type ChapterGroup<T> = {
  key: number;
  /** "ตอนที่ 51-100" — ใช้เลขตอนที่มีจริง ช่วงท้ายจึงจบที่ตอนล่าสุด */
  label: string;
  /** `index` คือลำดับในสารบัญทั้งเรื่อง ไม่ใช่ลำดับในช่วง */
  items: { chapter: T; index: number }[];
};

/**
 * แบ่งสารบัญเป็นช่วงตาม "เลขตอน" ไม่ใช่ลำดับในรายการ
 * — ตอนพิเศษ (51.5-1) จึงอยู่ช่วงเดียวกับตอน 51 และไม่ทำให้ช่วงหลังจากนั้นเลื่อน
 * ตอนที่ 0 รวมอยู่ในช่วงแรก ส่วนตอนที่ไม่มีเลข (อยู่ท้ายสารบัญ) รวมกับช่วงสุดท้าย
 */
export function groupChapters<T extends { id: string }>(chapters: T[]): ChapterGroup<T>[] {
  const groups: ChapterGroup<T>[] = [];
  let first = 0;

  chapters.forEach((chapter, index) => {
    const number = chapterOrder(chapter.id)[0];
    const last = groups[groups.length - 1];
    const key =
      number === undefined
        ? (last?.key ?? 0)
        : Math.max(0, Math.floor((number - 1) / GROUP_SIZE));

    let group = last;
    if (!group || group.key !== key) {
      group = { key, label: "ตอนอื่นๆ", items: [] };
      groups.push(group);
      first = number ?? 0;
    }

    group.items.push({ chapter, index });
    if (number !== undefined) {
      group.label = first === number ? `ตอนที่ ${number}` : `ตอนที่ ${first}-${number}`;
    }
  });

  return groups;
}

/** ช่วงที่มีตอนนี้อยู่ — หาไม่เจอ (ยังไม่เคยอ่าน/ไฟล์ถูกลบ) ให้ใช้ช่วงแรก */
export function findGroupKey<T extends { id: string }>(
  groups: ChapterGroup<T>[],
  chapterId: string | undefined,
): number {
  const found = groups.find((group) =>
    group.items.some(({ chapter }) => chapter.id === chapterId),
  );
  return (found ?? groups[0])?.key ?? 0;
}
