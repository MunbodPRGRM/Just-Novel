"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChapterGroupSection } from "@/components/chapter-group-section";
import { ChapterJump } from "@/components/chapter-jump";
import { Icon } from "@/components/icon";
import { ReadingSettingsSheet } from "@/components/reading-settings";
import { findGroupKey, groupChapters } from "@/lib/chapter-groups";
import { isChapterDone, markChapterDone, progressStore } from "@/lib/progress";
import { useAutoHideChrome } from "@/lib/reader-chrome";
import { chapterHref } from "@/lib/routes";
import { useLocalStore } from "@/lib/storage";

type ChapterLink = { id: string; title: string; isExtra: boolean };
type Neighbour = { id: string; title: string } | null;

type Props = {
  novelSlug: string;
  currentId: string;
  chapters: ChapterLink[];
  prev: Neighbour;
  next: Neighbour;
};

/**
 * แถบล่างของหน้าอ่าน: ตอนก่อนหน้า · เลือกตอน · ตั้งค่า · ตอนถัดไป
 * ซ่อน/แสดงพร้อมแถบบนผ่าน lib/reader-chrome.ts (ตัวนี้เป็นคนติดตั้งตัวจับการเลื่อนด้วย)
 */
export function ReaderBottomBar({ novelSlug, currentId, chapters, prev, next }: Props) {
  const [open, setOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const position = chapters.findIndex((chapter) => chapter.id === currentId) + 1;

  useAutoHideChrome(currentId);

  // ปุ่มลัดบนคอม: ← ตอนก่อนหน้า, → ตอนถัดไป
  const router = useRouter();
  const prevId = prev?.id;
  const nextId = next?.id;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      // Alt+← คือย้อนหน้าของเบราว์เซอร์, Shift+← คือขยายข้อความที่เลือก, กดแช่ไม่ให้วิ่งหลายตอน
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat) return;
      // กำลังพิมพ์โน้ต/เลขตอน หรือมีแผ่นเปิดทับอยู่
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select")) return;
      if (document.querySelector('[role="dialog"]')) return;

      const isNext = event.key === "ArrowRight";
      const id = isNext ? nextId : prevId;
      if (!id) return;
      event.preventDefault();
      if (isNext) markChapterDone(novelSlug, currentId);
      router.push(chapterHref(novelSlug, id));
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [router, novelSlug, currentId, prevId, nextId]);

  return (
    <>
      <nav
        data-chrome-bar="bottom"
        aria-label="นำทางตอน"
        className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-background/85 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      >
        <div className="mx-auto grid h-14 max-w-3xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-2 sm:px-3">
          <StepLink slug={novelSlug} chapter={prev} direction="prev" />

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-expanded={open}
              aria-label="เลือกตอน"
              className="flex h-11 items-center gap-2 whitespace-nowrap rounded-lg border border-border px-2.5 text-xs tabular-nums text-muted transition-colors hover:border-accent hover:text-accent"
            >
              <svg
                viewBox="0 0 20 20"
                aria-hidden="true"
                className="hidden h-4 w-4 sm:block"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              >
                <path d="M4 6h12M4 10h12M4 14h12" />
              </svg>
              {position} / {chapters.length}
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-expanded={settingsOpen}
              aria-label="ตั้งค่าการอ่าน"
              className="h-11 w-11 rounded-lg border border-border text-sm text-muted transition-colors hover:border-accent hover:text-accent"
            >
              <span className="font-reading">ก</span>
              <span className="font-reading text-xs">ก</span>
            </button>
          </div>

          <StepLink
            slug={novelSlug}
            chapter={next}
            direction="next"
            // กดไปตอนถัดไป = อ่านตอนนี้จบแล้ว (เหมือนปุ่มท้ายตอนใน chapter-nav.tsx)
            onNavigate={() => markChapterDone(novelSlug, currentId)}
          />
        </div>
      </nav>

      {settingsOpen ? <ReadingSettingsSheet onClose={closeSettings} /> : null}

      {open ? (
        <ChapterSheet
          novelSlug={novelSlug}
          currentId={currentId}
          chapters={chapters}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function StepLink({
  slug,
  chapter,
  direction,
  onNavigate,
}: {
  slug: string;
  chapter: Neighbour;
  direction: "prev" | "next";
  onNavigate?: () => void;
}) {
  const isPrev = direction === "prev";
  const label = isPrev ? "ตอนก่อนหน้า" : "ตอนถัดไป";
  const icon = <Icon name={isPrev ? "back" : "next"} className="h-6 w-6" />;
  const base = `flex h-11 w-16 items-center justify-center rounded-lg sm:w-24 ${
    isPrev ? "justify-self-start" : "justify-self-end"
  }`;

  if (!chapter) {
    return (
      <span
        role="img"
        aria-label={`ไม่มี${label}`}
        className={`${base} text-muted opacity-40`}
      >
        {icon}
      </span>
    );
  }

  return (
    <Link
      href={chapterHref(slug, chapter.id)}
      onClick={onNavigate}
      aria-label={`${label}: ${chapter.title}`}
      title={`${label}: ${chapter.title}`}
      className={`${base} text-foreground transition-colors hover:bg-accent-soft hover:text-accent`}
    >
      {icon}
    </Link>
  );
}

/** แผ่นสารบัญที่เลื่อนขึ้นจากล่างจอ — เปิดมาเลื่อนไปที่ตอนปัจจุบันให้เลย */
function ChapterSheet({
  novelSlug,
  currentId,
  chapters,
  onClose,
}: {
  novelSlug: string;
  currentId: string;
  chapters: ChapterLink[];
  onClose: () => void;
}) {
  const progress = useLocalStore(progressStore);
  const currentRef = useRef<HTMLAnchorElement>(null);
  const groups = groupChapters(chapters);
  // แผ่นนี้ mount ใหม่ทุกครั้งที่เปิด จึงเริ่มจากช่วงของตอนปัจจุบันเสมอ
  const [openKeys, setOpenKeys] = useState<number[]>(() => [findGroupKey(groups, currentId)]);

  const toggleGroup = (key: number) =>
    setOpenKeys((keys) =>
      keys.includes(key) ? keys.filter((item) => item !== key) : [...keys, key],
    );

  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: "center" });
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const renderChapter = (chapter: ChapterLink) => {
    const current = chapter.id === currentId;
    const done = isChapterDone(progress, novelSlug, chapter.id);

    return (
      <li key={chapter.id}>
        <Link
          ref={current ? currentRef : undefined}
          href={chapterHref(novelSlug, chapter.id)}
          onClick={onClose}
          aria-current={current ? "page" : undefined}
          className={`flex items-baseline gap-3 px-4 py-3 transition-colors hover:bg-accent-soft ${
            current ? "bg-accent-soft" : ""
          }`}
        >
          <span
            className={`shrink-0 tabular-nums text-muted ${
              chapter.isExtra ? "text-xs" : "w-8 text-sm"
            }`}
          >
            {chapter.id}
          </span>
          <span
            className={`min-w-0 flex-1 font-reading leading-snug ${
              current ? "text-accent" : done ? "text-muted" : ""
            }`}
          >
            {chapter.title}
          </span>
          <span className="shrink-0 text-xs text-muted">
            {current ? (
              "กำลังอ่าน"
            ) : done ? (
              <>
                <Icon name="check" className="h-4 w-4 text-accent" />
                <span className="sr-only">อ่านแล้ว</span>
              </>
            ) : null}
          </span>
        </Link>
      </li>
    );
  };

  // portal ออกไปที่ <body> — แถบล่างมี backdrop-blur ซึ่งทำให้ลูกที่เป็น fixed ถูกบีบอยู่ในแถบ
  return createPortal(
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/30" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="เลือกตอน"
        data-reader-ui
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[75vh] w-full max-w-3xl flex-col rounded-t-2xl border border-b-0 border-border bg-surface shadow-lg"
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
          <h2 className="text-sm font-semibold">
            สารบัญ <span className="font-normal text-muted">· {chapters.length} ตอน</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิด"
            className="-mr-2 h-11 w-11 rounded-lg text-muted transition-colors hover:text-accent"
          >
            ✕
          </button>
        </div>

        <div className="shrink-0 border-b border-border px-4 py-3">
          <ChapterJump novelSlug={novelSlug} chapters={chapters} onJump={onClose} />
        </div>

        {/* overscroll-contain กันเลื่อนสุดแล้วไปลากหน้าที่อยู่ข้างหลังต่อ */}
        <ol className="pb-safe flex-1 divide-y divide-border overflow-y-auto overscroll-contain">
          {groups.length > 1
            ? groups.map((group) => (
                <ChapterGroupSection
                  key={group.key}
                  label={group.label}
                  doneCount={
                    group.items.filter(({ chapter }) =>
                      isChapterDone(progress, novelSlug, chapter.id),
                    ).length
                  }
                  total={group.items.length}
                  open={openKeys.includes(group.key)}
                  onToggle={() => toggleGroup(group.key)}
                >
                  {group.items.map(({ chapter }) => renderChapter(chapter))}
                </ChapterGroupSection>
              ))
            : chapters.map(renderChapter)}
        </ol>
      </div>
    </div>,
    document.body,
  );
}
