"use client";

import { useCallback, useRef, useState, type ChangeEvent } from "react";
import { BottomSheet, PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/bottom-sheet";
import { Icon } from "@/components/icon";
import { BackupError, restoreBackup, saveBackup, shareBackup } from "@/lib/backup";
import { IS_APP } from "@/lib/routes";

/** ปุ่มสำรอง/กู้คืนตำแหน่งอ่านกับโน้ต — ใช้ทั้งเว็บและแอป */
export function BackupButton() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="สำรองข้อมูล"
        title="สำรองข้อมูล"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border text-muted transition-colors hover:border-accent hover:text-accent"
      >
        <Icon name="backup" />
      </button>
      {open ? <BackupSheet onClose={close} /> : null}
    </>
  );
}

function BackupSheet({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function run(failure: string, job: () => Promise<string | null>) {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await job());
    } catch (error) {
      console.error(error);
      setMessage(error instanceof BackupError ? error.message : failure);
    } finally {
      setBusy(false);
    }
  }

  function save() {
    const failure = IS_APP
      ? "บันทึกลงเครื่องไม่ได้ ลองใช้ปุ่มส่งไปแอปอื่นแทน"
      : "สำรองไม่สำเร็จ ลองใหม่อีกครั้ง";
    void run(failure, async () => {
      const place = await saveBackup();
      return IS_APP ? `บันทึกไว้ที่ ${place}` : "ดาวน์โหลดไฟล์สำรองแล้ว";
    });
  }

  function share() {
    void run("ส่งไฟล์สำรองไม่สำเร็จ", async () =>
      (await shareBackup()) ? "ส่งไฟล์สำรองแล้ว เช็กให้แน่ใจว่าไฟล์ไปถึงที่ที่เลือก" : null,
    );
  }

  function onPick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    void run("กู้คืนไม่สำเร็จ", async () => {
      const { chapters, notes } = await restoreBackup(file);
      if (chapters === 0 && notes === 0) return "ข้อมูลในเครื่องครบอยู่แล้ว ไม่มีอะไรต้องเพิ่ม";
      return `กู้คืนแล้ว: ตำแหน่งอ่าน ${chapters} ตอน · โน้ต ${notes} อัน`;
    });
  }

  return (
    <BottomSheet title="สำรองข้อมูล" busy={busy} onClose={onClose}>
      <input
        ref={inputRef}
        type="file"
        // บางแอปส่ง .json มาเป็นชนิดอื่น
        accept="application/json,text/plain,application/octet-stream"
        onChange={onPick}
        className="hidden"
      />
      {message ? (
        <p role="status" className="break-words rounded-lg bg-accent-soft p-3 text-accent">
          {message}
        </p>
      ) : null}
      <p className="text-xs leading-relaxed text-muted">
        เก็บตำแหน่งอ่าน ตอนที่อ่านจบ และโน้ต/ไฮไลต์ไว้ในไฟล์เดียว ใช้ย้ายระหว่างเว็บกับแอปได้
        ตอนกู้คืนจะรวมกับที่มีอยู่ ไม่ลบของเดิม
      </p>
      <button type="button" disabled={busy} className={PRIMARY_BUTTON} onClick={save}>
        สำรองเป็นไฟล์
      </button>
      {IS_APP ? (
        <button type="button" disabled={busy} className={SECONDARY_BUTTON} onClick={share}>
          ส่งไฟล์สำรองไปแอปอื่น
        </button>
      ) : null}
      <button
        type="button"
        disabled={busy}
        className={SECONDARY_BUTTON}
        onClick={() => inputRef.current?.click()}
      >
        กู้คืนจากไฟล์
      </button>
    </BottomSheet>
  );
}
