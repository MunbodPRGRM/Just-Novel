"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AutoScrollBar } from "@/components/auto-scroll-bar";
import { ChapterBody } from "@/components/chapter-body";
import { Icon } from "@/components/icon";
import { ScrollTopButton } from "@/components/scroll-top-button";
import { setAutoScroll, useAutoScrollRunning } from "@/lib/auto-scroll";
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
import { prefsStore } from "@/lib/prefs";
import {
  getChapterProgress,
  markChapterDone,
  progressStore,
  saveProgress,
} from "@/lib/progress";
import { setChromeHidden, toggleChrome } from "@/lib/reader-chrome";
import { toAnchor, type Anchor } from "@/lib/selection";
import { linkedBlockId } from "@/lib/routes";
import { useLocalStore } from "@/lib/storage";
import { useDismiss } from "@/lib/use-dismiss";
import { LONG_PRESS_MS, useSelectionDraft } from "@/lib/use-selection";

/** นิ้ว/เมาส์ขยับเกินนี้ระหว่างกด = ลากหรือเลื่อน ไม่ใช่แตะ */
const TAP_MOVE_TOLERANCE = 10;
/** โซนแตะเพื่อเลื่อน — ล่างกว้างกว่าเพราะใช้บ่อยกว่าและนิ้วโป้งถึงง่าย */
const PAGE_UP_ZONE = 0.25;
const PAGE_DOWN_ZONE = 0.65;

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
  const autoScrolling = useAutoScrollRunning();
  // ออกจากตอนแล้วไม่เลื่อนต่อในตอนถัดไปเอง
  useEffect(() => () => setAutoScroll(false), []);
  const [resumeBlock, setResumeBlock] = useState<number | null>(null);
  /** ย่อหน้าที่อ่านอยู่ก่อนกด "ขึ้นบนสุด" — ยังไม่ว่าง = งดบันทึกตำแหน่ง ของเดิมจะได้ไม่ถูกทับ */
  const [returnBlock, setReturnBlock] = useState<number | null>(null);
  const returnRef = useRef<number | null>(null);
  /** บันทึกตำแหน่งล่าสุดทันที แล้วคืนย่อหน้าที่บันทึก — effect ด้านล่างเป็นคนใส่ให้ */
  const saveNowRef = useRef<(() => number) | null>(null);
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

  const holdReturn = useCallback((block: number | null) => {
    returnRef.current = block;
    setReturnBlock(block);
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
      if (scrolled && returnRef.current === null) saveProgress(novelSlug, chapterId, latest);
    };

    const measure = () => {
      frame = 0;
      // เปลี่ยนหน้าแล้วเบราว์เซอร์ยังส่ง scroll มาอีกรอบก่อน effect นี้ถูกถอด ตอนนั้นเนื้อหาหลุดจาก
      // หน้าไปแล้ว ทุกย่อหน้าวัดได้ 0 — ถ้าไม่ข้าม ตำแหน่งที่ค้างไว้จะโดนทับเป็นท้ายตอน
      if (!article.isConnected) return;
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
      // อ่านเลยจุดเดิมไปแล้ว ไม่ต้องกลับ — เริ่มบันทึกต่อตามปกติ
      if (returnRef.current !== null && block > returnRef.current) holdReturn(null);
      // เขียนลง localStorage ห่างๆ พอ ไม่ต้องทุกเฟรมที่เลื่อน
      window.clearTimeout(timer);
      timer = window.setTimeout(flush, 400);
    };

    const onScroll = () => {
      scrolled = true;
      if (!frame) frame = window.requestAnimationFrame(measure);
    };

    saveNowRef.current = () => {
      measure();
      flush();
      return latest.block;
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
      saveNowRef.current = null;
    };
  }, [novelSlug, chapterId, holdReturn]);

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
    if (linkedBlockId() || window.scrollY > 40) return;
    const saved = getChapterProgress(progressStore.read(), novelSlug, chapterId);
    if (!saved || saved.block <= 0 || saved.done) return;
    setResumeBlock(saved.block);
  }, [novelSlug, chapterId]);

  // มาจากลิงก์ #block-N (แผงโน้ต) → กระพริบให้เห็นว่าอยู่ตรงไหน
  useEffect(() => {
    const flashHash = () => {
      const id = linkedBlockId();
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
    if (prefsStore.read().tapPaging) {
      const at = event.clientY / window.innerHeight;
      if (at >= PAGE_DOWN_ZONE) return scrollPage(1);
      if (at <= PAGE_UP_ZONE) return scrollPage(-1);
    }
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
        className="fixed inset-x-0 top-[calc(3.5rem+var(--safe-top))] z-20 h-[3px] bg-transparent"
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
      {autoScrolling ? <AutoScrollBar /> : null}

      {resumeBlock === null && returnBlock === null && !autoScrolling && !draft && !editing ? (
        <ScrollTopButton
          reader
          onPress={() => {
            const block = saveNowRef.current?.() ?? 0;
            if (block > 0) holdReturn(block);
          }}
        />
      ) : null}

      {returnBlock !== null && !autoScrolling && !draft && !editing ? (
        <ResumeBar
          label="ขึ้นมาบนสุดแล้ว"
          action="กลับไปที่เดิม"
          onResume={() => {
            scrollToBlock(returnBlock);
            holdReturn(null);
          }}
          onDismiss={() => holdReturn(null)}
        />
      ) : null}

      {resumeBlock !== null && !autoScrolling && !draft && !editing ? (
        <ResumeBar
          label="อ่านตอนนี้ค้างไว้"
          action="อ่านต่อจากที่ค้าง"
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
            className="h-11 w-11 rounded-full border border-border transition-transform hover:scale-110 sm:h-6 sm:w-6"
            style={{ backgroundColor: `var(--hl-${color})` }}
          />
        ))}
        <span className="mx-1 h-5 w-px bg-border" />
        <button
          type="button"
          onClick={() => onPick("yellow", true)}
          aria-label="ไฮไลต์แล้วเขียนโน้ต"
          title="เขียนโน้ต"
          className="flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:text-accent sm:h-8 sm:w-8"
        >
          <Icon name="pencil" />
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
            className={`h-11 w-11 rounded-full border-2 transition-transform hover:scale-110 sm:h-5 sm:w-5 ${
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
          aria-label="ลบไฮไลต์และโน้ตนี้"
          title="ลบ"
          className="ml-auto flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:text-accent sm:h-8 sm:w-8"
        >
          <Icon name="trash" />
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="เสร็จ"
          className="ml-1 flex h-11 w-11 items-center justify-center rounded-lg bg-accent-soft text-accent sm:hidden"
        >
          <Icon name="check" />
        </button>
      </div>
    </div>
  );
}

function ResumeBar({
  label,
  action,
  onResume,
  onDismiss,
}: {
  label: string;
  action: string;
  onResume: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      data-reader-ui
      className="reader-float-bottom fixed inset-x-0 z-30 mx-auto flex w-[min(28rem,calc(100%-1.5rem))] items-center gap-2 rounded-full border border-border bg-surface p-1.5 pl-4 shadow-lg"
    >
      <span className="hidden flex-1 truncate text-xs text-muted xs:block">
        {label}
      </span>
      <button
        type="button"
        onClick={onResume}
        className="min-h-11 flex-1 rounded-full bg-accent-soft px-4 text-xs text-accent xs:flex-none"
      >
        {action}
      </button>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="ปิด"
        className="h-11 w-11 shrink-0 rounded-full text-muted transition-colors hover:text-accent"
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

/** เลื่อนหนึ่งหน้าจอ เหลือบรรทัดเดิมไว้ราวสองบรรทัดให้ตาหาที่อ่านต่อเจอ */
function scrollPage(direction: 1 | -1) {
  const bars = [...document.querySelectorAll<HTMLElement>("[data-chrome-bar]")]
    .filter((bar) => getComputedStyle(bar).visibility !== "hidden")
    .reduce((sum, bar) => sum + bar.offsetHeight, 0);
  const body = document.querySelector(".reading-body");
  const line = body ? parseFloat(getComputedStyle(body).lineHeight) || 34 : 34;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  window.scrollBy({
    top: direction * (window.innerHeight - bars - line * 2),
    behavior: calm ? "auto" : "smooth",
  });
}

function flash(element: HTMLElement) {
  element.classList.remove("block-flash");
  // บังคับให้เบราว์เซอร์เริ่ม animation ใหม่แม้กดซ้ำที่เดิม
  void element.offsetWidth;
  element.classList.add("block-flash");
}
