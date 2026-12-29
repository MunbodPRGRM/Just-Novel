"use client";

import { clampNumber, createLocalStore } from "./storage";
import { PREFS_KEY } from "./storage-keys";

/** ค่าที่ปรับได้ในแถบตั้งค่าการอ่าน — เก็บใน localStorage คีย์เดียว */
export type Theme = "light" | "sepia" | "dark" | "black";
export type ThemeMode = "system" | Theme;
export type ReadingFont = "serif" | "sans";

export type Prefs = {
  theme: ThemeMode;
  /** ขนาดตัวอักษรเนื้อเรื่อง (px) */
  fontSize: number;
  /** line-height เนื้อเรื่อง (เท่าของขนาดตัวอักษร) */
  lineHeight: number;
  /** ช่องว่างระหว่างย่อหน้า (em) */
  paragraphGap: number;
  /** ขอบซ้าย-ขวาของเนื้อเรื่อง (px ต่อข้าง) */
  margin: number;
  font: ReadingFont;
  /** ความสว่างตัวอักษรเนื้อเรื่องในธีมมืด (%) */
  darkText: number;
  /** กันจอดับระหว่างอยู่หน้าอ่าน */
  keepAwake: boolean;
  /** แตะล่าง/บนจอเพื่อเลื่อนทีละหน้าจอ (แตะกลางยังสลับแถบเหมือนเดิม) */
  tapPaging: boolean;
  /** ระดับความเร็วเลื่อนอัตโนมัติ */
  autoScrollSpeed: number;
};

export const DEFAULT_PREFS: Prefs = {
  theme: "system",
  fontSize: 19,
  lineHeight: 1.8,
  paragraphGap: 0.8,
  margin: 20,
  font: "serif",
  darkText: 100,
  keepAwake: true,
  tapPaging: false,
  autoScrollSpeed: 3,
};

export const FONT_SIZE = { min: 15, max: 28, step: 1 };
export const LINE_HEIGHT = { min: 1.5, max: 2.6, step: 0.1 };
export const PARAGRAPH_GAP = { min: 0.2, max: 2, step: 0.1 };
export const MARGIN = { min: 8, max: 48, step: 4 };
export const AUTO_SCROLL_SPEED = { min: 1, max: 10, step: 1 };
/** ที่ 60% ยังได้ contrast ราว 5.8:1 — ต่ำกว่านี้เริ่มอ่านยาก */
export const DARK_TEXT = { min: 60, max: 100, step: 5 };

/** ค่าเริ่มต้นก่อนมี paragraphGap — ดู parsePrefs */
const LEGACY_LINE_HEIGHT = 2;

const THEMES: ThemeMode[] = ["system", "light", "sepia", "dark", "black"];

/** ปัดเหลือทศนิยมหนึ่งตำแหน่ง กันเศษลอยจากการบวกทีละ 0.1 */
function toTenth(value: number) {
  return Math.round(value * 10) / 10;
}

function parsePrefs(raw: unknown): Prefs {
  if (typeof raw !== "object" || raw === null) return DEFAULT_PREFS;
  const data = raw as Partial<Prefs>;

  // ข้อมูลเก่าบันทึกทุกค่าพร้อมกัน แม้ผู้ใช้จะแค่เปลี่ยนธีม — เลข 2 ที่ติดมาจึงเป็นค่าเริ่มต้นเดิม
  // ไม่ใช่ค่าที่ตั้งใจเลือก (components/prefs-boot-script.tsx ต้องใช้เงื่อนไขเดียวกัน)
  const legacyDefault =
    data.paragraphGap === undefined && data.lineHeight === LEGACY_LINE_HEIGHT;

  return {
    theme: THEMES.includes(data.theme as ThemeMode) ? (data.theme as ThemeMode) : "system",
    fontSize: Math.round(
      clampNumber(data.fontSize, FONT_SIZE.min, FONT_SIZE.max, DEFAULT_PREFS.fontSize),
    ),
    lineHeight: toTenth(
      clampNumber(
        legacyDefault ? undefined : data.lineHeight,
        LINE_HEIGHT.min,
        LINE_HEIGHT.max,
        DEFAULT_PREFS.lineHeight,
      ),
    ),
    paragraphGap: toTenth(
      clampNumber(
        data.paragraphGap,
        PARAGRAPH_GAP.min,
        PARAGRAPH_GAP.max,
        DEFAULT_PREFS.paragraphGap,
      ),
    ),
    margin: Math.round(
      clampNumber(data.margin, MARGIN.min, MARGIN.max, DEFAULT_PREFS.margin),
    ),
    font: data.font === "sans" ? "sans" : "serif",
    darkText: Math.round(
      clampNumber(data.darkText, DARK_TEXT.min, DARK_TEXT.max, DEFAULT_PREFS.darkText),
    ),
    keepAwake: data.keepAwake !== false,
    tapPaging: data.tapPaging === true,
    autoScrollSpeed: Math.round(
      clampNumber(
        data.autoScrollSpeed,
        AUTO_SCROLL_SPEED.min,
        AUTO_SCROLL_SPEED.max,
        DEFAULT_PREFS.autoScrollSpeed,
      ),
    ),
  };
}

export const prefsStore = createLocalStore<Prefs>(PREFS_KEY, DEFAULT_PREFS, parsePrefs);

export function setPrefs(patch: Partial<Prefs>) {
  prefsStore.set((prev) => parsePrefs({ ...prev, ...patch }));
}

export function resolveTheme(mode: ThemeMode): Theme {
  if (mode !== "system") return mode;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** ดำสนิทเป็นธีมมืดชนิดหนึ่ง — ใช้คลาส .dark ร่วมกันแล้วทับแค่บางสี */
export function isDarkTheme(theme: Theme) {
  return theme === "dark" || theme === "black";
}

/** เขียนค่าลง <html> — ทุกอย่างในเว็บอิงตัวแปร CSS ชุดนี้ */
export function applyPrefs(prefs: Prefs) {
  const root = document.documentElement;
  const theme = resolveTheme(prefs.theme);

  const dark = isDarkTheme(theme);

  root.classList.toggle("dark", dark);
  root.dataset.theme = theme;
  root.style.setProperty("color-scheme", dark ? "dark" : "light");
  root.style.setProperty("--reading-dark-text", `${prefs.darkText}%`);
  root.style.setProperty("--reading-size", `${prefs.fontSize}px`);
  root.style.setProperty("--reading-leading", String(prefs.lineHeight));
  root.style.setProperty("--reading-gap", `${prefs.paragraphGap}em`);
  root.style.setProperty("--reading-margin", `${prefs.margin}px`);
  root.dataset.readingFont = prefs.font;
  syncThemeColor();
}

/**
 * ให้แถบ URL ของเบราว์เซอร์มือถือเป็นสีเดียวกับพื้นหลังเว็บ
 * อ่านค่าจาก --background ที่เพิ่งถูกสลับ จะได้ไม่ต้องเขียนโค้ดสีซ้ำอีกที่
 */
export function syncThemeColor() {
  const root = document.documentElement;
  const color = getComputedStyle(root).getPropertyValue("--background").trim();
  if (!color) return;

  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.appendChild(meta);
  }
  meta.content = color;
}
