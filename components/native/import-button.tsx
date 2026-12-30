"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { BottomSheet, PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/bottom-sheet";
import { Icon } from "@/components/icon";
import { reloadNovels, type AppNovel } from "@/lib/app-data";
import { clearImported, readImported } from "@/lib/import-db";
import {
  planImport,
  readZip,
  saveImport,
  type ImportPlan,
  type ZipContent,
} from "@/lib/import-zip";

type Props = { novels: AppNovel[]; onChange: (novels: AppNovel[]) => void };

/** ปุ่มนำเข้าตอนใหม่จาก zip (เฉพาะแอป) */
export function ImportButton(props: Props) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="นำเข้านิยาย"
        title="นำเข้านิยาย"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border text-muted transition-colors hover:border-accent hover:text-accent"
      >
        <Icon name="import" />
      </button>
      {open ? <ImportSheet {...props} onClose={close} /> : null}
    </>
  );
}

type Step =
  | { name: "pick"; message?: string }
  | { name: "busy"; text: string }
  | { name: "target"; zip: ZipContent }
  | { name: "confirm"; plan: ImportPlan; skipped: string[] };

/** ให้จอวาดข้อความ "กำลัง..." ก่อน เพราะงานแตก zip จะยึดเครื่องไว้ชั่วครู่ */
const nextPaint = () => new Promise((resolve) => setTimeout(resolve, 50));

function ImportSheet({ novels, onChange, onClose }: Props & { onClose: () => void }) {
  const [step, setStep] = useState<Step>({ name: "pick" });
  const [targets, setTargets] = useState<Record<string, string>>({});
  const inputRef = useRef<HTMLInputElement>(null);

  /** ทำงานที่อาจพัง โดยพังแล้วกลับไปหน้าเลือกไฟล์พร้อมบอกเหตุผล */
  async function run(text: string, failure: string, job: () => Promise<Step>) {
    setStep({ name: "busy", text });
    await nextPaint();
    try {
      setStep(await job());
    } catch (error) {
      console.error(error);
      const full = error instanceof DOMException && error.name === "QuotaExceededError";
      setStep({ name: "pick", message: full ? "พื้นที่ในเครื่องไม่พอ ยังไม่มีอะไรถูกบันทึก" : failure });
    }
  }

  async function review(zip: ZipContent, chosen: Record<string, string>): Promise<Step> {
    const plan = await planImport(zip.groups, novels, chosen);
    return { name: "confirm", plan, skipped: zip.skipped };
  }

  function onPick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // ล้างค่าไว้ เลือกไฟล์เดิมซ้ำจะได้ยังทำงาน
    event.target.value = "";
    if (!file) return;
    void run("กำลังอ่านไฟล์…", "เปิดไฟล์นี้ไม่ได้ ต้องเป็นไฟล์ .zip ที่ไม่เสีย", async () => {
      const zip = await readZip(file, novels);
      if (zip.groups.length === 0) {
        return { name: "pick", message: "ไม่พบไฟล์ตอน (.md) ที่ใช้ได้ใน zip นี้" };
      }
      setTargets({});
      if (zip.groups.some((group) => group.slug === null)) return { name: "target", zip };
      return review(zip, {});
    });
  }

  function save(plan: ImportPlan) {
    void run("กำลังบันทึก…", "บันทึกไม่สำเร็จ ยังไม่มีอะไรเปลี่ยน", async () => {
      await saveImport(plan);
      onChange(await reloadNovels());
      return { name: "pick", message: `นำเข้าเรียบร้อย ${plan.chapters.length} ตอน` };
    });
  }

  function clear() {
    void run("กำลังลบ…", "ลบไม่สำเร็จ", async () => {
      await clearImported();
      onChange(await reloadNovels());
      return { name: "pick", message: "ลบตอนที่นำเข้าแล้ว เหลือเฉพาะที่มากับแอป" };
    });
  }

  return (
    <BottomSheet title="นำเข้านิยาย" busy={step.name === "busy"} onClose={onClose}>
      <input
        ref={inputRef}
        type="file"
        // octet-stream: บางแอป (LINE, Drive) ส่ง zip มาโดยไม่บอกชนิดไฟล์
        accept="application/zip,application/x-zip-compressed,application/octet-stream"
        onChange={onPick}
        className="hidden"
      />

      {step.name === "busy" ? (
        <p role="status" className="py-8 text-center text-muted">
          {step.text}
        </p>
      ) : null}

      {step.name === "pick" ? (
        <>
          {step.message ? (
            <p role="status" className="rounded-lg bg-accent-soft p-3 text-accent">
              {step.message}
            </p>
          ) : null}
          <p className="text-xs leading-relaxed text-muted">
            เลือกไฟล์ zip ที่มีไฟล์ตอน (.md) ตอนที่มีอยู่แล้วและเนื้อหาเหมือนเดิมจะถูกข้าม
            ตำแหน่งอ่านและโน้ตไม่ถูกแตะ
          </p>
          <button type="button" className={PRIMARY_BUTTON} onClick={() => inputRef.current?.click()}>
            เลือกไฟล์ zip
          </button>
          <ClearImported onClear={clear} />
        </>
      ) : null}

      {step.name === "target" ? (
        <>
          <p className="text-xs leading-relaxed text-muted">
            ไม่รู้ว่าตอนเหล่านี้เป็นของเรื่องไหน เลือกให้หน่อย
          </p>
          {step.zip.groups
            .filter((group) => group.slug === null)
            .map((group) => (
              <label key={group.folder} className="block">
                <span className="text-xs text-muted">
                  {group.folder || "ไฟล์ที่ไม่อยู่ในโฟลเดอร์"} · {group.chapters.length} ตอน (
                  {chapterRange(group.chapters.map((chapter) => chapter.id))})
                </span>
                <select
                  value={targets[group.folder] ?? ""}
                  onChange={(event) => {
                    const { value } = event.target;
                    setTargets((before) => ({ ...before, [group.folder]: value }));
                  }}
                  className="mt-1 min-h-11 w-full rounded-lg border border-border bg-background px-3 text-sm"
                >
                  <option value="">ไม่นำเข้า</option>
                  {novels.map((novel) => (
                    <option key={novel.slug} value={novel.slug}>
                      {novel.title}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          <button
            type="button"
            className={PRIMARY_BUTTON}
            onClick={() => {
              const { zip } = step;
              void run("กำลังตรวจ…", "ตรวจไฟล์ไม่สำเร็จ", () => review(zip, targets));
            }}
          >
            ต่อไป
          </button>
        </>
      ) : null}

      {step.name === "confirm" ? (
        <>
          <ul className="divide-y divide-border">
            {step.plan.summary.map((row) => (
              <li key={row.slug} className="py-2">
                <p className="font-reading font-semibold leading-snug">{row.title}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {[
                    row.isNew ? "เรื่องใหม่" : null,
                    row.added ? `ตอนใหม่ ${row.added}` : null,
                    row.updated ? `แก้ไข ${row.updated}` : null,
                    row.same ? `เหมือนเดิม ${row.same}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "ข้อมูลเรื่อง/ปก"}
                </p>
              </li>
            ))}
          </ul>
          {step.skipped.length > 0 ? (
            <details className="text-xs text-muted">
              <summary className="min-h-11 content-center">
                ข้ามไป {step.skipped.length} ไฟล์
              </summary>
              <ul className="space-y-1 pb-2">
                {step.skipped.map((name) => (
                  <li key={name} className="break-words">
                    {name}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          {step.plan.chapters.length > 0 || step.plan.novels.length > 0 ? (
            <button type="button" className={PRIMARY_BUTTON} onClick={() => save(step.plan)}>
              {step.plan.chapters.length > 0
                ? `นำเข้า ${step.plan.chapters.length} ตอน`
                : "อัปเดตข้อมูลเรื่อง/ปก"}
            </button>
          ) : (
            <p className="text-center text-xs text-muted">ไม่มีอะไรใหม่ให้นำเข้า</p>
          )}
          <button type="button" className={SECONDARY_BUTTON} onClick={() => setStep({ name: "pick" })}>
            ยกเลิก
          </button>
        </>
      ) : null}
    </BottomSheet>
  );
}

function chapterRange(ids: string[]) {
  const sorted = [...ids].sort((a, b) => parseFloat(a) - parseFloat(b));
  return sorted.length > 1 ? `${sorted[0]}–${sorted[sorted.length - 1]}` : sorted[0];
}

/** ทางถอยเมื่อนำเข้าผิดไฟล์ — ซ่อนไว้ถ้ายังไม่เคยนำเข้า */
function ClearImported({ onClear }: { onClear: () => void }) {
  const [count, setCount] = useState(0);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    readImported().then(({ novels, chapters }) => setCount(chapters.length || novels.length), () => {});
  }, []);

  if (count === 0) return null;
  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="min-h-11 text-xs text-muted underline-offset-4 hover:text-accent hover:underline"
      >
        ลบตอนที่นำเข้าทั้งหมด
      </button>
    );
  }
  return (
    <div className="rounded-lg border border-border p-3 text-xs">
      <p className="text-muted">
        ลบทุกตอนที่นำเข้าเอง เหลือเฉพาะที่มากับแอปใช่ไหม? (ตำแหน่งอ่านและโน้ตยังอยู่)
      </p>
      <div className="mt-3 flex gap-3">
        <button type="button" className={PRIMARY_BUTTON} onClick={onClear}>
          ลบ
        </button>
        <button type="button" className={SECONDARY_BUTTON} onClick={() => setConfirming(false)}>
          ยกเลิก
        </button>
      </div>
    </div>
  );
}
