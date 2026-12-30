"use client";

import { mergeNotes, notesStore, parseNotes } from "./notes";
import { mergeProgress, parseProgress, progressStore } from "./progress";
import { IS_APP } from "./routes";

/**
 * สำรอง/กู้คืนตำแหน่งอ่านกับโน้ตเป็นไฟล์ JSON ไฟล์เดียว — เว็บกับแอปใช้ไฟล์เดียวกันได้
 * กู้คืน = รวมกับของในเครื่อง ไม่ใช่ทับ จึงกู้จากไฟล์เก่าได้โดยไม่เสียที่อ่านไปแล้ว
 */
const APP_ID = "just-novel";

export class BackupError extends Error {}

function backupFile() {
  const now = new Date();
  const two = (value: number) => String(value).padStart(2, "0");
  const day = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  // มีเวลาด้วย — แอปที่ลงใหม่เขียนทับไฟล์ของตัวที่ถอนไปแล้วไม่ได้
  const time = `${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
  return {
    name: `just-novel-backup-${day}-${time}.json`,
    text: JSON.stringify({
      app: APP_ID,
      version: 1,
      createdAt: now.getTime(),
      progress: progressStore.read(),
      notes: notesStore.read(),
    }),
  };
}

/** แอป: เปิดหน้าต่างแชร์ของเครื่อง (Drive, LINE ฯลฯ) — คืน false ถ้าผู้ใช้ปิดไปก่อน */
export async function shareBackup(): Promise<boolean> {
  const { name, text } = backupFile();
  const { Directory, Encoding, Filesystem } = await import("@capacitor/filesystem");
  const { Share } = await import("@capacitor/share");
  const { uri } = await Filesystem.writeFile({
    path: name,
    data: text,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
  });
  try {
    await Share.share({ files: [uri], dialogTitle: "เก็บไฟล์สำรองไว้ที่ไหน" });
  } catch (error) {
    if (error instanceof Error && /cancel/i.test(error.message)) return false;
    throw error;
  }
  return true;
}

/** บันทึกลงเครื่อง คืนที่อยู่ไฟล์ไว้บอกผู้ใช้ */
export async function saveBackup(): Promise<string> {
  const { name, text } = backupFile();

  if (IS_APP) {
    // WebView ของ Android ดาวน์โหลดไฟล์เองไม่ได้ — เขียนลงโฟลเดอร์เอกสาร ซึ่งยังอยู่แม้ถอนแอป
    const { Directory, Encoding, Filesystem } = await import("@capacitor/filesystem");
    await Filesystem.writeFile({
      path: name,
      data: text,
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
    });
    return `Documents/${name}`;
  }

  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return name;
}

/** รวมข้อมูลจากไฟล์เข้ากับของในเครื่อง คืนจำนวนที่เปลี่ยน */
export async function restoreBackup(file: File): Promise<{ chapters: number; notes: number }> {
  let data: { app?: unknown; version?: unknown; progress?: unknown; notes?: unknown } | null;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new BackupError("ไฟล์นี้อ่านไม่ได้ ต้องเป็นไฟล์สำรองของ Just Novel (.json)");
  }
  if (data?.app !== APP_ID) throw new BackupError("ไฟล์นี้ไม่ใช่ไฟล์สำรองของ Just Novel");
  if (data.version !== 1) throw new BackupError("ไฟล์นี้มาจากรุ่นที่ใหม่กว่า อัปเดตก่อนแล้วลองใหม่");

  const progress = mergeProgress(progressStore.read(), parseProgress(data.progress));
  const before = notesStore.read();
  const notes = mergeNotes(before, parseNotes(data.notes));

  const savedProgress = progressStore.set(progress.map);
  const savedNotes = notesStore.set(notes);
  if (!savedProgress || !savedNotes) {
    throw new BackupError("พื้นที่เก็บข้อมูลไม่พอ กู้คืนได้ไม่ครบ เก็บไฟล์สำรองไว้ก่อน");
  }
  return { chapters: progress.changed, notes: notes.length - before.length };
}
