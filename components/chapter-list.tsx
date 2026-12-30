"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ChapterGroupSection } from "@/components/chapter-group-section";
import { ChapterJump } from "@/components/chapter-jump";
import { Icon, type IconName } from "@/components/icon";
import { findGroupKey, groupChapters } from "@/lib/chapter-groups";
import { chapterHref } from "@/lib/routes";
import { setTocView, tocStore } from "@/lib/toc";
import { recordChapters, seenStore } from "@/lib/seen";
import { useLocalStore } from "@/lib/storage";
import { readingMinutes } from "@/lib/labels";
import {
  getChapterProgress,
  isChapterDone,
  markDoneUpTo,
  progressStore,
  setChapterDone,
} from "@/lib/progress";

type Chapter = { id: string; isExtra: boolean; title: string; charCount: number };

const rowId = (chapterId: string) => `chapter-row-${chapterId}`;

/** สารบัญ + สถานะการอ่านของแต่ละตอน (อ่านจบแล้ว / ค้างไว้กี่ %) */
export function ChapterList({
  novelSlug,
  chapters,
}: {
  novelSlug: string;
  chapters: Chapter[];
}) {
  const progress = useLocalStore(progressStore);
  const { newestFirst, unreadOnly } = useLocalStore(tocStore);
  /** ตอนที่เพิ่งกดติ๊กเอง แล้วยังมีตอนก่อนหน้าค้างอยู่ — ถามว่าจะติ๊กรวดให้ไหม */
  const [backfill, setBackfill] = useState<{ at: number; ids: string[] } | null>(null);

  const groups = useMemo(() => groupChapters(chapters), [chapters]);
  const [openKeys, setOpenKeys] = useState<number[]>(() => [findGroupKey(groups, undefined)]);

  // กางช่วงที่อ่านค้างไว้ให้ครั้งเดียวตอนเปิดหน้า — ไม่ผูกกับ progress ตรงๆ
  // เพราะการติ๊กตอนเปลี่ยน lastChapter ได้ แล้วช่วงที่กำลังดูอยู่จะพับเอง
  useEffect(() => {
    const lastChapter = progressStore.read()[novelSlug]?.lastChapter;
    setOpenKeys([findGroupKey(groups, lastChapter)]);
  }, [groups, novelSlug]);

  const seen = useLocalStore(seenStore);
  useEffect(() => {
    recordChapters(
      novelSlug,
      chapters.map((chapter) => chapter.id),
    );
  }, [novelSlug, chapters]);

  /** เพิ่งเพิ่มเข้ามา และยังไม่เคยเปิดอ่าน */
  const isNew = (id: string) =>
    seen[novelSlug]?.fresh[id] !== undefined &&
    getChapterProgress(progress, novelSlug, id) === null;

  /** ตอนที่รอเลื่อนไปหา — แถวอาจยังไม่ถูกเรนเดอร์จนกว่าช่วงของมันจะกาง */
  const [scrollTo, setScrollTo] = useState<string | null>(null);
  useEffect(() => {
    if (!scrollTo) return;
    const row = document.getElementById(rowId(scrollTo));
    row?.scrollIntoView({ block: "center" });
    row?.classList.add("block-flash");
    setScrollTo(null);
    // เอาคลาสออกเมื่อจบ ไม่งั้นกดซ้ำแล้วไม่กระพริบอีก
    row?.addEventListener("animationend", () => row.classList.remove("block-flash"), {
      once: true,
    });
  }, [scrollTo]);

  const doneTotal = chapters.filter((chapter) =>
    isChapterDone(progress, novelSlug, chapter.id),
  ).length;

  const lastChapter = progress[novelSlug]?.lastChapter;
  const hasLast = chapters.some((chapter) => chapter.id === lastChapter);

  const goToLast = () => {
    if (!lastChapter) return;
    const key = findGroupKey(groups, lastChapter);
    setOpenKeys((keys) => (keys.includes(key) ? keys : [...keys, key]));
    // ตอนล่าสุดมักอ่านจบแล้ว ถ้ายังกรองอยู่จะไม่มีแถวให้เลื่อนไปหา
    if (isChapterDone(progress, novelSlug, lastChapter)) setTocView({ unreadOnly: false });
    setScrollTo(lastChapter);
  };

  // แถวที่กำลังถามเรื่องติ๊กย้อนหลังต้องอยู่ต่อ ไม่งั้นคำถามหายไปพร้อมแถวที่เพิ่งติ๊ก
  const visible = <T extends { chapter: Chapter; index: number }>(items: T[]) => {
    const kept = unreadOnly
      ? items.filter(
          ({ chapter, index }) =>
            backfill?.at === index || !isChapterDone(progress, novelSlug, chapter.id),
        )
      : items;
    return newestFirst ? [...kept].reverse() : kept;
  };

  const sections = groups
    .map((group) => ({ ...group, shown: visible(group.items) }))
    .filter((group) => group.shown.length > 0);
  if (newestFirst) sections.reverse();

  const toggleGroup = (key: number) =>
    setOpenKeys((keys) =>
      keys.includes(key) ? keys.filter((item) => item !== key) : [...keys, key],
    );

  const toggle = (index: number, done: boolean) => {
    const chapter = chapters[index];
    setChapterDone(novelSlug, chapter.id, !done);
    setBackfill(null);
    if (done) return;

    // อ่านเรียงตอนกันอยู่แล้ว การติ๊กตอนกลางเรื่องมักแปลว่าตอนก่อนหน้าก็อ่านจบไปหมดแล้ว
    const pending = chapters
      .slice(0, index)
      .filter((item) => !getChapterProgress(progress, novelSlug, item.id)?.done)
      .map((item) => item.id);

    if (pending.length > 0) setBackfill({ at: index, ids: pending });
  };

  const renderChapter = (chapter: Chapter, index: number) => {
    const saved = getChapterProgress(progress, novelSlug, chapter.id);
    const done = saved?.done ?? false;

    return (
      <li key={chapter.id} id={rowId(chapter.id)}>
        <div className="flex items-stretch">
          <Link
            href={chapterHref(novelSlug, chapter.id)}
            className="flex min-w-0 flex-1 items-baseline gap-3 py-4 pl-4 pr-2 transition-colors hover:bg-accent-soft sm:gap-4 sm:pl-5"
          >
            {/* ตอนพิเศษมี id ยาว (51.5-1) ใส่ในช่องเลขตอนกว้างคงที่ไม่พอ */}
            <span
              className={`shrink-0 tabular-nums text-muted ${
                chapter.isExtra ? "text-xs" : "w-6 text-sm sm:w-8"
              }`}
            >
              {chapter.id}
            </span>

            <span className="min-w-0 flex-1 leading-snug">
              <span className={`font-reading ${done ? "text-muted" : ""}`}>
                {chapter.title}
              </span>
              {isNew(chapter.id) ? (
                <span className="ml-2 inline-block rounded-full bg-accent px-2 py-0.5 align-middle text-[11px] leading-none text-background">
                  ใหม่
                </span>
              ) : null}
              {saved && !done && saved.percent > 0 ? (
                <span className="mt-1 block text-xs tabular-nums text-accent">
                  อ่านค้างไว้ {saved.percent}%
                </span>
              ) : null}
            </span>

            <span className="shrink-0 text-xs tabular-nums text-muted">
              {/* อ่านแล้วดูจากวงกลมติ๊กข้างๆ พอ ไม่ต้องมีคำซ้ำ */}
              {done ? null : (
                <span className="flex items-center gap-1">
                  <Icon name="clock" className="h-3.5 w-3.5" />
                  {readingMinutes(chapter.charCount)}
                  <span className="sr-only">นาที</span>
                </span>
              )}
            </span>
          </Link>

          {/* อยู่นอก <a> — ปุ่มซ้อนในลิงก์ไม่ได้ */}
          <button
            type="button"
            onClick={() => toggle(index, done)}
            aria-pressed={done}
            aria-label={
              done ? `ยกเลิกอ่านแล้ว ${chapter.title}` : `ทำเครื่องหมายว่าอ่านแล้ว ${chapter.title}`
            }
            className="group flex w-11 shrink-0 items-center justify-center transition-colors hover:bg-accent-soft sm:w-12"
          >
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full border text-[11px] leading-none transition-colors ${
                done
                  ? "border-accent bg-accent text-background"
                  : "border-border text-transparent group-hover:border-accent"
              }`}
            >
              ✓
            </span>
          </button>
        </div>

        {backfill?.at === index ? (
          <div className="flex flex-wrap items-center gap-3 border-t border-border bg-accent-soft/40 px-4 py-3 text-xs sm:px-5">
            <span className="text-muted">
              ติ๊กตอนก่อนหน้าที่ยังไม่ได้อ่านให้ด้วยไหม? ({backfill.ids.length} ตอน)
            </span>

            <button
              type="button"
              onClick={() => {
                markDoneUpTo(novelSlug, [...backfill.ids, chapter.id]);
                setBackfill(null);
              }}
              className="ml-auto min-h-11 rounded-lg border border-accent bg-accent-soft px-4 text-accent"
            >
              ติ๊กทั้งหมด
            </button>

            <button
              type="button"
              onClick={() => setBackfill(null)}
              className="min-h-11 rounded-lg border border-border px-4 text-muted transition-colors hover:text-foreground"
            >
              ไม่ต้อง
            </button>
          </div>
        ) : null}
      </li>
    );
  };

  return (
    <>
      <div className="mt-3">
        {doneTotal > 0 ? (
          <div className="mb-3">
            <p className="text-xs tabular-nums text-muted">
              อ่านแล้ว {doneTotal}/{chapters.length} ตอน (
              {/* ปัดลง — ยังเหลือสักตอนก็ต้องไม่ขึ้น 100% */}
              {Math.floor((doneTotal / chapters.length) * 100)}%)
            </p>
            <div aria-hidden="true" className="mt-2 h-1 overflow-hidden rounded-full bg-border">
              <div
                className="h-full bg-accent"
                style={{ width: `${(doneTotal / chapters.length) * 100}%` }}
              />
            </div>
          </div>
        ) : null}
        <ChapterJump novelSlug={novelSlug} chapters={chapters} />
        <div className="mt-2 flex flex-wrap gap-2">
          <ToolButton icon="sort" onClick={() => setTocView({ newestFirst: !newestFirst })}>
            {newestFirst ? "ใหม่ก่อน" : "เก่าก่อน"}
          </ToolButton>
          <ToolButton
            icon="filter"
            pressed={unreadOnly}
            onClick={() => setTocView({ unreadOnly: !unreadOnly })}
          >
            ยังไม่อ่าน
          </ToolButton>
          {hasLast ? (
            <ToolButton icon="bookmark" label="ไปตอนล่าสุดที่อ่าน" onClick={goToLast}>
              ล่าสุด
            </ToolButton>
          ) : null}
        </div>
      </div>
      {sections.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted">
          อ่านครบทุกตอนแล้ว
        </p>
      ) : (
        <ol className="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
          {groups.length > 1
            ? sections.map((group) => (
                <ChapterGroupSection
                  key={group.key}
                  label={group.label}
                  doneCount={
                    group.items.filter(({ chapter }) => isChapterDone(progress, novelSlug, chapter.id))
                      .length
                  }
                  total={group.items.length}
                newCount={group.items.filter(({ chapter }) => isNew(chapter.id)).length}
                  open={openKeys.includes(group.key)}
                  onToggle={() => toggleGroup(group.key)}
                >
                  {group.shown.map(({ chapter, index }) => renderChapter(chapter, index))}
                </ChapterGroupSection>
              ))
            : sections[0].shown.map(({ chapter, index }) => renderChapter(chapter, index))}
        </ol>
      )}
    </>
  );
}

function ToolButton({
  icon,
  label,
  pressed,
  onClick,
  children,
}: {
  icon: IconName;
  /** ชื่อเต็มเมื่อคำบนปุ่มย่อไว้ */
  label?: string;
  /** ใส่เฉพาะปุ่มที่เป็นสวิตช์เปิด/ปิด */
  pressed?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      aria-label={label}
      title={label}
      className={`flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-xs transition-colors hover:border-accent hover:text-accent ${
        pressed ? "border-accent bg-accent-soft text-accent" : "border-border text-muted"
      }`}
    >
      <Icon name={icon} className="h-4 w-4" />
      {children}
    </button>
  );
}
