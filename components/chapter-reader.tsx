"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChapterBody } from "@/components/chapter-body";
import type { Block } from "@/lib/markdown";
import {
  addNote,
  notesStore,
  removeNote,
  updateNote,
  HIGHLIGHT_COLORS,
  type HighlightColor,
  type Note,
} from "@/lib/notes";
import {
  getChapterProgress,
  markChapterDone,
  progressStore,
  saveProgress,
} from "@/lib/progress";
import { setChromeHidden, toggleChrome } from "@/lib/reader-chrome";
import { toAnchor, type Anchor } from "@/lib/selection";
import { useLocalStore } from "@/lib/storage";
import { useDismiss } from "@/lib/use-dismiss";
import { LONG_PRESS_MS, useSelectionDraft } from "@/lib/use-selection";

/** นิ้ว/เมาส์ขยับเกินนี้ระหว่างกด = ลากหรือเลื่อน ไม่ใช่แตะ */
const TAP_MOVE_TOLERANCE = 10;

type Props = {
  novelSlug: string;
  chapterId: string;
  blocks: Block[];
};

/**
 * ส่วนที่ต้องรู้จักเบราว์เซอร์ของหน้าอ่าน — จำตำแหน่งอ่าน, ไฮไลต์, โน้ต
 * เนื้อหาเองมาจาก server component แล้วส่งลงมาเป็น props (ไม่ได้ fetch เพิ่ม)
 */
export function ChapterReader({ novelSlug, chapterId, blocks }: Props) {
  const articleRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const notes = useLocalStore(notesStore);
  const [percent, setPercent] = useState(0);
  const { draft, selecting, preview, clearDraft } = useSelectionDraft(articleRef);
  const [editing, setEditing] = useState<{ id: string; anchor: Anchor } | null>(null);
  const [resumeBlock, setResumeBlock] = useState<number | null>(null);
  /** จุดที่เริ่มกด — ไว้แยกว่า click ที่ตามมาเป็น "แตะ" จริงหรือเปล่า */
  const pressRef = useRef<{ time: number; x: number; y: number; busy: boolean } | null>(
    null,
  );

  const chapterNotes = useMemo(
    () =>
      notes.filter((note) => note.novel === novelSlug && note.chapter === chapterId),
    [notes, novelSlug, chapterId],
  );

  const scrollToBlock = useCallback((block: number) => {
    const target = articleRef.current?.querySelector<HTMLElement>(
      `[data-block="${block}"]`,
    );
    if (!target) return;
    target.scrollIntoView({ block: "start", behavior: "smooth" });
    flash(target);
  }, []);

  // ── ตำแหน่งอ่านล่าสุด ────────────────────────────────────────────────
  useEffect(() => {
    const article = articleRef.current;
    if (!article) return;

    const elements = Array.from(article.querySelectorAll<HTMLElement>("[data-block]"));
    const latest = { block: 0, percent: 0 };
    let scrolled = false;
    let frame = 0;
    let timer = 0;

    const flush = () => {
      window.clearTimeout(timer);
      if (scrolled) saveProgress(novelSlug, chapterId, latest);
    };

    const measure = () => {
      frame = 0;
      // ย่อหน้าที่ขอบบนเลยใต้แถบ header ไปแล้ว = ย่อหน้าที่กำลังอ่านอยู่
      let block = 0;
      for (const element of elements) {
        if (element.getBoundingClientRect().top > 140) break;
        block = Number(element.dataset.block);
      }

      const max = document.documentElement.scrollHeight - window.innerHeight;
      const value = max <= 0 ? 100 : Math.round((window.scrollY / max) * 100);

      latest.block = block;
      latest.percent = Math.min(100, Math.max(0, value));
      setPercent(latest.percent);

      if (!scrolled) return;
      // เขียนลง localStorage ห่างๆ พอ ไม่ต้องทุกเฟรมที่เลื่อน
      window.clearTimeout(timer);
      timer = window.setTimeout(flush, 400);
    };

    const onScroll = () => {
      scrolled = true;
      if (!frame) frame = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("pagehide", flush);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [novelSlug, chapterId]);

  // ── อ่านจบตอนแล้วหรือยัง ─────────────────────────────────────────────
  // ดูจาก "เห็นท้ายเนื้อหาหรือยัง" ตรงๆ ไม่ใช่ % ของหน้า — ปุ่มนำทางท้ายหน้ากินที่
  // จนบางตอนเลื่อนสุดแล้วยังไม่ถึงเกณฑ์ %, บนมือถือแถบ URL ยุบ/ขยายก็ทำค่าเพี้ยนอีก
  // ตอนสั้นที่ไม่ต้องเลื่อนเลยก็ติ๊กให้ตั้งแต่เปิด (ตัวจับ % เดิมไม่เคยเซฟให้ ถ้าไม่มี scroll)
  useEffect(() => {
    const end = endRef.current;
    if (!end) return;

    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      markChapterDone(novelSlug, chapterId);
      observer.disconnect();
    });

    observer.observe(end);
    return () => observer.disconnect();
  }, [novelSlug, chapterId]);

  // เปิดตอนที่ค้างไว้ค้างกลางเรื่อง → เสนอให้กระโดดไปต่อ (ไม่เลื่อนให้เอง)
  useEffect(() => {
    if (window.location.hash || window.scrollY > 40) return;
    const saved = getChapterProgress(progressStore.read(), novelSlug, chapterId);
    if (!saved || saved.block <= 0 || saved.done) return;
    setResumeBlock(saved.block);
  }, [novelSlug, chapterId]);

  // มาจากลิงก์ #block-N (แผงโน้ต) → กระพริบให้เห็นว่าอยู่ตรงไหน
  useEffect(() => {
    const flashHash = () => {
      const id = window.location.hash.slice(1);
      if (!id.startsWith("block-")) return;
      const target = document.getElementById(id);
      if (target) flash(target);
    };

    flashHash();
    window.addEventListener("hashchange", flashHash);
    return () => window.removeEventListener("hashchange", flashHash);
  }, []);

  const createNote = (color: HighlightColor, withNote: boolean) => {
    if (!draft) return;
    const note = addNote({
      novel: novelSlug,
      chapter: chapterId,
      block: draft.block,
      start: draft.start,
      end: draft.end,
      text: draft.text,
      note: "",
      color,
    });

    clearDraft();
    if (withNote) setEditing({ id: note.id, anchor: draft.anchor });
  };

  // เลือกข้อความ/เปิดกล่องโน้ตอยู่ → เก็บแถบบน-ล่างไว้ก่อน ไม่ให้บังแถบเครื่องมือ
  useEffect(() => {
    if (draft || editing) setChromeHidden(true);
  }, [draft, editing]);

  const onArticlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    pressRef.current = {
      time: event.timeStamp,
      x: event.clientX,
      y: event.clientY,
      // ถ้ามีข้อความที่เลือกค้าง/กล่องโน้ตเปิดอยู่ การแตะครั้งนี้มีไว้ปิดสิ่งนั้น ไม่ใช่สลับแถบ
      busy: draft !== null || editing !== null,
    };
  };

  const onArticleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const press = pressRef.current;
    pressRef.current = null;

    // คลิกไฮไลต์เดิม → เปิดกล่องแก้โน้ต/เปลี่ยนสี/ลบ
    const mark = target.closest<HTMLElement>("mark[data-note-id]");
    if (mark) {
      clearDraft();
      setEditing({ id: mark.dataset.noteId!, anchor: toAnchor(mark.getBoundingClientRect()) });
      return;
    }

    // แตะเนื้อหาเปล่าๆ → สลับแถบบน-ล่าง
    // ไม่นับ: กดค้าง (เข้าโหมดเลือกข้อความ), ลาก, ลากเลือกด้วยเมาส์, กดปุ่ม/ลิงก์
    if (!press || press.busy) return;
    if (event.timeStamp - press.time >= LONG_PRESS_MS) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > TAP_MOVE_TOLERANCE) return;
    if (window.getSelection()?.isCollapsed === false) return;
    if (target.closest("a, button, [data-reader-ui]")) return;
    toggleChrome();
  };

  const editingNote = editing
    ? (chapterNotes.find((note) => note.id === editing.id) ?? null)
    : null;

  return (
    <>
      {/* data-chrome-progress: แถบบนซ่อนเมื่อไหร่ เส้นนี้เลื่อนขึ้นไปติดขอบจอแทน (globals.css) */}
      <div
        data-chrome-progress
        className="fixed inset-x-0 top-14 z-20 h-[3px] bg-transparent"
        aria-hidden="true"
      >
        <div
          className="h-full bg-accent transition-[width] duration-150 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>

      <div ref={articleRef} onPointerDown={onArticlePointerDown} onClick={onArticleClick}>
        <ChapterBody blocks={blocks} notes={chapterNotes} preview={preview} />
      </div>

      {/* เส้นสิ้นสุดเนื้อหา — โผล่พ้นขอบล่างจอเมื่อไหร่ถือว่าอ่านจบตอน */}
      <div ref={endRef} aria-hidden="true" className="h-px" />

      {/* ระหว่างที่นิ้วยังลากอยู่ซ่อนไว้ก่อน — ให้เห็นข้อความที่กำลังคลุมเต็มๆ */}
      {draft && !selecting ? (
        <SelectionToolbar
          anchor={draft.anchor}
          clamped={draft.clamped}
          onPick={createNote}
        />
      ) : null}

      {editingNote && editing ? (
        <NoteEditor
          note={editingNote}
          anchor={editing.anchor}
          onClose={() => setEditing(null)}
        />
      ) : null}

      {/* กล่องลอยย้ายขึ้นไปอยู่บนแล้ว แต่ยังหลบให้ตอนเลือกข้อความ/เขียนโน้ต —
          ล่างจอตอนนั้นมีทั้งแถบของเบราว์เซอร์เองและคีย์บอร์ดเบียดอยู่ */}
      {resumeBlock !== null && !draft && !editing ? (
        <ResumeBar
          onResume={() => {
            scrollToBlock(resumeBlock);
            setResumeBlock(null);
          }}
          onDismiss={() => setResumeBlock(null)}
        />
      ) : null}
    </>
  );
}

function SelectionToolbar({
  anchor,
  clamped,
  onPick,
}: {
  anchor: Anchor;
  clamped: boolean;
  onPick: (color: HighlightColor, withNote: boolean) => void;
}) {
  return (
    <div
      data-reader-ui
      style={anchorVars(anchor, clamped ? 84 : 56)}
      className={`floating-panel border border-border bg-surface px-3 py-2 shadow-lg ${
        clamped ? "rounded-2xl" : "rounded-full sm:px-2 sm:py-1.5"
      }`}
    >
      {/* โน้ตหนึ่งอันผูกกับย่อหน้าเดียว (ดู Note ใน lib/notes.ts) — ลากเลยไปก็ตัดให้ */}
      {clamped ? (
        <p className="mb-2 text-center text-[11px] text-muted">
          เลือกได้ทีละย่อหน้า — ไฮไลต์ถึงท้ายย่อหน้านี้
        </p>
      ) : null}

      <div className="flex items-center justify-center gap-1.5 sm:gap-1">
        {HIGHLIGHT_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            onClick={() => onPick(color, false)}
            aria-label={`ไฮไลต์สี ${color}`}
            className="h-8 w-8 rounded-full border border-border transition-transform hover:scale-110 sm:h-6 sm:w-6"
            style={{ backgroundColor: `var(--hl-${color})` }}
          />
        ))}
        <span className="mx-1 h-5 w-px bg-border" />
        <button
          type="button"
          onClick={() => onPick("yellow", true)}
          className="rounded-full px-3 py-1.5 text-xs text-muted transition-colors hover:text-accent sm:px-2 sm:py-0.5"
        >
          + โน้ต
        </button>
      </div>
    </div>
  );
}

function NoteEditor({
  note,
  anchor,
  onClose,
}: {
  note: Note;
  anchor: Anchor;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(note.note);

  useDismiss(ref, true, onClose);

  // เขียนกลับตอนปิดกล่อง — ไม่ต้องมีปุ่มบันทึกให้กดทุกครั้ง
  const textRef = useRef(text);
  textRef.current = text;
  useEffect(
    () => () => {
      updateNote(note.id, { note: textRef.current.trim() });
    },
    [note.id],
  );

  return (
    <div
      ref={ref}
      data-reader-ui
      style={anchorVars(anchor, 160)}
      className="floating-panel floating-panel-wide rounded-xl border border-border bg-surface p-3 shadow-lg"
    >
      <p className="line-clamp-2 border-l-2 border-accent pl-2 text-xs italic text-muted">
        {note.text}
      </p>

      {/* text-base บนมือถือ — ช่องพิมพ์ที่เล็กกว่า 16px ทำให้ iOS ซูมหน้าจอเองตอนโฟกัส */}
      <textarea
        autoFocus
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="โน้ตของฉัน…"
        rows={3}
        className="mt-3 w-full resize-none rounded-lg border border-border bg-background p-2 text-base outline-none focus:border-accent sm:text-sm"
      />

      <div className="mt-2 flex items-center gap-1">
        {HIGHLIGHT_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            onClick={() => updateNote(note.id, { color })}
            aria-label={`เปลี่ยนเป็นสี ${color}`}
            className={`h-7 w-7 rounded-full border transition-transform hover:scale-110 sm:h-5 sm:w-5 ${
              note.color === color ? "border-accent" : "border-border"
            }`}
            style={{ backgroundColor: `var(--hl-${color})` }}
          />
        ))}

        <button
          type="button"
          onClick={() => {
            removeNote(note.id);
            onClose();
          }}
          className="ml-auto rounded-lg px-3 py-1.5 text-xs text-muted transition-colors hover:text-accent"
        >
          ลบ
        </button>

        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted transition-colors hover:border-accent hover:text-accent sm:hidden"
        >
          เสร็จ
        </button>
      </div>
    </div>
  );
}

function ResumeBar({
  onResume,
  onDismiss,
}: {
  onResume: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      data-reader-ui
      className="reader-float-bottom fixed inset-x-0 z-30 mx-auto flex w-[min(28rem,calc(100%-1.5rem))] items-center gap-2 rounded-full border border-border bg-surface p-1.5 pl-4 shadow-lg"
    >
      <span className="hidden flex-1 truncate text-xs text-muted xs:block">
        อ่านตอนนี้ค้างไว้
      </span>
      <button
        type="button"
        onClick={onResume}
        className="flex-1 rounded-full bg-accent-soft px-3 py-2 text-xs text-accent xs:flex-none"
      >
        อ่านต่อจากที่ค้าง
      </button>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="ปิด"
        className="h-8 w-8 shrink-0 rounded-full text-muted transition-colors hover:text-accent"
      >
        ✕
      </button>
    </div>
  );
}

/**
 * ตำแหน่งของกล่องลอยบนจอกว้าง — วางเหนือข้อความที่เลือก ถ้าที่ด้านบนไม่พอค่อยย้ายลงล่าง
 * ส่งออกเป็นตัวแปร CSS เพราะบนมือถือ .floating-panel ไม่สนค่าพวกนี้ (ยึดล่างจอแทน)
 */
function anchorVars(anchor: Anchor, height = 56): React.CSSProperties {
  const above = anchor.top > height + 80;

  return {
    "--anchor-top": `${above ? anchor.top - 10 : anchor.bottom + 10}px`,
    "--anchor-left": `${Math.min(Math.max(anchor.left, 150), window.innerWidth - 150)}px`,
    "--anchor-shift": above ? "-100%" : "0",
  } as React.CSSProperties;
}

function flash(element: HTMLElement) {
  element.classList.remove("block-flash");
  // บังคับให้เบราว์เซอร์เริ่ม animation ใหม่แม้กดซ้ำที่เดิม
  void element.offsetWidth;
  element.classList.add("block-flash");
}
