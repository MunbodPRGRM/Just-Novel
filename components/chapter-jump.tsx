"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Icon } from "@/components/icon";
import { chapterHref } from "@/lib/routes";

/** ช่องพิมพ์เลขตอนแล้วเปิดตอนนั้นเลย — ใช้ทั้งหน้าเรื่องและแผ่นเลือกตอน */
export function ChapterJump({
  novelSlug,
  chapters,
  onJump,
}: {
  novelSlug: string;
  chapters: { id: string }[];
  /** เรียกก่อนเปลี่ยนหน้า เช่น ปิดแผ่นเลือกตอน */
  onJump?: () => void;
}) {
  const router = useRouter();
  const errorId = useId();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const typed = value.trim();
    if (!typed) return;

    // "007" → "7" แต่ id ตอนพิเศษ (51.5-1) ใช้ตามที่พิมพ์
    const id = /^\d+$/.test(typed) ? String(Number(typed)) : typed;
    if (!chapters.some((chapter) => chapter.id === id)) {
      setError(
        `ไม่มีตอนที่ ${typed} (มีตอนที่ ${chapters[0]?.id} ถึง ${chapters[chapters.length - 1]?.id})`,
      );
      return;
    }

    onJump?.();
    router.push(chapterHref(novelSlug, id));
  };

  return (
    <form onSubmit={submit} className="min-w-0">
      <div className="flex gap-2">
        {/* text-base — ช่องที่เล็กกว่า 16px ทำให้ iOS ซูมหน้าจอเองตอนโฟกัส */}
        <input
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          inputMode="numeric"
          enterKeyHint="go"
          autoComplete="off"
          maxLength={12}
          placeholder="ไปตอนที่…"
          aria-label="ไปตอนที่"
          aria-invalid={error !== null}
          aria-describedby={error ? errorId : undefined}
          className="h-11 w-full min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-base outline-none focus:border-accent"
        />
        <button
          type="submit"
          aria-label="ไปตอนนี้"
          className="flex h-11 w-14 shrink-0 items-center justify-center rounded-lg border border-accent bg-accent-soft text-accent"
        >
          <Icon name="go" />
        </button>
      </div>
      {error ? (
        <p id={errorId} role="alert" className="mt-2 text-xs text-accent">
          {error}
        </p>
      ) : null}
    </form>
  );
}
