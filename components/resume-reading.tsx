"use client";

import Link from "next/link";
import { useMemo } from "react";
import { getResume, progressStore } from "@/lib/progress";
import { chapterHref } from "@/lib/routes";
import { useLocalStore } from "@/lib/storage";

type NovelInput = {
  slug: string;
  title: string;
  chapters: { id: string; title: string }[];
};

type Props = {
  novels: NovelInput[];
};

/**
 * การ์ด "อ่านต่อ" ในหน้าของแต่ละเรื่อง (หน้าแรกไม่มีแล้ว — ผู้ใช้สั่งเอาออก)
 * อ่านจาก localStorage จึงว่างเปล่าตอน server render แล้วค่อยโผล่มาหลัง hydrate
 */
export function ResumeReading({ novels }: Props) {
  const progress = useLocalStore(progressStore);

  const items = useMemo(
    () =>
      novels
        .map((novel) => {
          const resume = getResume(progress, novel.slug);
          if (!resume) return null;

          const at = novel.chapters.findIndex(
            (chapter) => chapter.id === resume.chapter,
          );
          if (at === -1) return null;

          // อ่านตอนนั้นจบแล้ว → ชวนอ่านตอนถัดไปแทน
          const done = resume.done;
          const target = done ? (novel.chapters[at + 1] ?? null) : novel.chapters[at];
          if (!target) return null;

          return {
            novel,
            chapter: target,
            percent: done ? 0 : resume.percent,
            block: done ? 0 : resume.block,
            updatedAt: resume.updatedAt,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [novels, progress],
  );

  if (items.length === 0) return null;

  return (
    <section className="mt-6">
      <h2 className="text-sm font-semibold text-muted">อ่านต่อ</h2>

      <ul className="mt-3 space-y-3">
        {items.map((item) => (
          <li key={item.novel.slug}>
            <Link
              href={chapterHref(
                item.novel.slug,
                item.chapter.id,
                item.block > 0 ? item.block : undefined,
              )}
              className="block rounded-xl border border-accent/40 bg-accent-soft/50 p-4 transition-colors hover:border-accent"
            >
              <p className="font-reading leading-snug">{item.chapter.title}</p>

              <div className="mt-3 flex items-center gap-3">
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-border">
                  <div className="h-full bg-accent" style={{ width: `${item.percent}%` }} />
                </div>
                <span className="shrink-0 text-xs tabular-nums text-accent">
                  {item.percent > 0 ? `${item.percent}%` : "เริ่มตอนใหม่"}
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
