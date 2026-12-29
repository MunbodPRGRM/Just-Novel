"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "@/components/icon";
import { setAutoScroll } from "@/lib/auto-scroll";
import {
  DARK_TEXT,
  DEFAULT_PREFS,
  FONT_SIZE,
  LINE_HEIGHT,
  MARGIN,
  PARAGRAPH_GAP,
  isDarkTheme,
  prefsStore,
  resolveTheme,
  setPrefs,
  type ReadingFont,
  type ThemeMode,
} from "@/lib/prefs";
import { useLocalStore } from "@/lib/storage";
import { useDismiss } from "@/lib/use-dismiss";

/**
 * swatch = สีพื้นของธีมนั้น (ตาม globals.css) ยกเว้น "มืด" ที่ใช้สีอ่อนกว่าจริง
 * เพราะวางข้างดำสนิทแล้วแยกกันไม่ออก
 */
const THEME_OPTIONS: { value: ThemeMode; label: string; swatch: string; tick: string }[] = [
  { value: "light", label: "สว่าง", swatch: "#faf8f4", tick: "#8a5a2b" },
  { value: "sepia", label: "ซีเปีย", swatch: "#ecd9b4", tick: "#85501f" },
  { value: "dark", label: "มืด", swatch: "#3a352f", tick: "#ffffff" },
  { value: "black", label: "ดำสนิท", swatch: "#000000", tick: "#ffffff" },
  { value: "system", label: "ตามระบบ", swatch: "linear-gradient(90deg, #faf8f4 50%, #14120f 50%)", tick: "#c98a3c" },
];

/** ป้ายตัวเลือกเขียนด้วยฟอนต์ของตัวเอง — เห็นความต่างหัวตัวอักษรก่อนกดเลือก */
const FONT_OPTIONS: { value: ReadingFont; label: string; className: string }[] = [
  { value: "serif", label: "มีหัว", className: "font-reading" },
  { value: "sans", label: "ไม่มีหัว", className: "font-loopless" },
];

/** ปุ่ม "ก" บนแถบบน — เปิดแผงปรับธีม/ขนาดตัวอักษรของการอ่าน */
export function ReadingSettings() {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useDismiss(wrapRef, open, useCallback(() => setOpen(false), []));

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label="ตั้งค่าการอ่าน"
        className="h-11 min-w-11 rounded-lg border border-border px-2.5 text-sm transition-colors hover:border-accent hover:text-accent"
      >
        <span className="font-reading">ก</span>
        <span className="font-reading text-xs">ก</span>
      </button>

      {open ? (
        <div className="absolute right-0 top-full z-30 mt-2 max-h-[calc(100dvh-5rem)] w-[min(22rem,calc(100vw-1.5rem))] overflow-y-auto rounded-xl border border-border bg-surface p-4 shadow-lg">
          <SettingsFields />
        </div>
      ) : null}
    </div>
  );
}

/** แผ่นตั้งค่าจากล่างจอ (หน้าอ่าน) — เตี้ยและไม่มีม่านดำ ให้เห็นเนื้อหาเปลี่ยนตามระหว่างปรับ */
export function ReadingSettingsSheet({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // ฉากหลังใสรับการแตะไว้เอง — แตะปิดแผ่นแล้วไม่ทะลุไปสลับแถบ/โดนไฮไลต์ แต่ยังเลื่อนเนื้อหาได้
  return createPortal(
    <div className="fixed inset-0 z-40 flex items-end justify-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label="ตั้งค่าการอ่าน"
        data-reader-ui
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[48vh] w-full max-w-3xl flex-col rounded-t-2xl border border-b-0 border-border bg-surface shadow-[0_-8px_24px_rgb(0_0_0/0.15)]"
      >
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
          <h2 className="text-sm font-semibold">ตั้งค่าการอ่าน</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิด"
            className="-mr-2 h-11 w-11 rounded-lg text-muted transition-colors hover:text-accent"
          >
            ✕
          </button>
        </div>
        <div className="pb-safe flex-1 overflow-y-auto overscroll-contain px-4 pt-3">
          <Field icon="autoScroll" label="เลื่อนอัตโนมัติ">
            <button
              type="button"
              onClick={() => {
                onClose();
                setAutoScroll(true);
              }}
              className="h-11 w-full rounded-lg border border-border text-xs text-muted transition-colors hover:border-accent hover:text-accent"
            >
              เริ่มเลื่อน (แตะจอเพื่อหยุด)
            </button>
          </Field>
          <SettingsFields />
        </div>
      </div>
    </div>,
    document.body,
  );
}

function SettingsFields() {
  const prefs = useLocalStore(prefsStore);

  return (
    <>
      <Field icon="theme" label="โหมดแสดงผล">
        <ThemePicker value={prefs.theme} onChange={(theme) => setPrefs({ theme })} />
      </Field>

      {/* แผงนี้เปิดหลัง hydrate เสมอ จึงถามธีมจริงของเครื่องได้เลย */}
      {isDarkTheme(resolveTheme(prefs.theme)) ? (
        <Field icon="sun" label="ความสว่างตัวอักษร">
          <Stepper
            value={prefs.darkText}
            {...DARK_TEXT}
            onChange={(darkText) => setPrefs({ darkText })}
            format={(value) => `${value}%`}
          />
        </Field>
      ) : null}

      <Field icon="textSize" label="ขนาดตัวอักษร">
        <Stepper
          value={prefs.fontSize}
          {...FONT_SIZE}
          onChange={(fontSize) => setPrefs({ fontSize })}
          format={(value) => `${value}px`}
        />
      </Field>

      <Field icon="lineHeight" label="ระยะห่างบรรทัด">
        <Stepper
          value={prefs.lineHeight}
          {...LINE_HEIGHT}
          onChange={(lineHeight) => setPrefs({ lineHeight })}
          format={(value) => value.toFixed(1)}
        />
      </Field>

      <Field icon="paragraphGap" label="ช่องว่างระหว่างย่อหน้า">
        <Stepper
          value={prefs.paragraphGap}
          {...PARAGRAPH_GAP}
          onChange={(paragraphGap) => setPrefs({ paragraphGap })}
          format={(value) => value.toFixed(1)}
        />
      </Field>

      <Field icon="margin" label="ขอบซ้าย-ขวา">
        <Stepper
          value={prefs.margin}
          {...MARGIN}
          onChange={(margin) => setPrefs({ margin })}
          format={(value) => `${value}px`}
        />
      </Field>

      <Field icon="font" label="ฟอนต์เนื้อเรื่อง">
        <Segmented
          options={FONT_OPTIONS}
          value={prefs.font}
          onChange={(font) => setPrefs({ font })}
        />
      </Field>

      <Field icon="tap" label="แตะเพื่อเลื่อน">
        <Switch label="แตะเพื่อเลื่อน" on={prefs.tapPaging} onChange={(tapPaging) => setPrefs({ tapPaging })} />
        {prefs.tapPaging ? (
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
            แตะล่างจอ = ไปต่อ · บนจอ = ย้อน · กลางจอ = ซ่อน/แสดงแถบ
          </p>
        ) : null}
      </Field>

      <Field icon="awake" label="กันจอดับระหว่างอ่าน">
        {"wakeLock" in navigator ? (
          <Switch label="กันจอดับระหว่างอ่าน" on={prefs.keepAwake} onChange={(keepAwake) => setPrefs({ keepAwake })} />
        ) : (
          <p className="text-xs leading-relaxed text-muted">
            เบราว์เซอร์นี้ไม่รองรับ (ต้องเปิดเว็บผ่าน HTTPS)
          </p>
        )}
      </Field>

      <button
        type="button"
        onClick={() => setPrefs(DEFAULT_PREFS)}
        className="mt-1 w-full rounded-lg min-h-11 px-2 text-xs text-muted transition-colors hover:text-accent"
      >
        คืนค่าเริ่มต้น
      </button>
    </>
  );
}

function Field({
  icon,
  label,
  children,
}: {
  icon: IconName;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-2 flex min-h-11 items-center gap-3">
      <Icon name={icon} className="-mr-1 h-[18px] w-[18px] shrink-0 text-muted" />
      <span className="w-24 shrink-0 text-xs font-medium leading-snug text-muted">{label}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** วงกลมสีของแต่ละธีม พร้อมชื่อธีมที่เลือกอยู่ (สีเข้มสองแบบกับ "ตามระบบ" ดูจากสีอย่างเดียวไม่ชัด) */
function ThemePicker({
  value,
  onChange,
}: {
  value: ThemeMode;
  onChange: (value: ThemeMode) => void;
}) {
  return (
    <div>
      <div className="flex flex-wrap justify-between">
        {THEME_OPTIONS.map((option) => {
          const active = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange(option.value)}
              aria-pressed={active}
              aria-label={option.label}
              title={option.label}
              className="flex h-11 w-11 items-center justify-center"
            >
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-full border-2 ${
                  active ? "border-accent" : "border-border"
                }`}
                style={{ background: option.swatch, color: option.tick }}
              >
                {active ? <Icon name="check" /> : null}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-0.5 text-center text-xs text-muted">
        {THEME_OPTIONS.find((option) => option.value === value)?.label}
      </p>
    </div>
  );
}

function Switch({
  label,
  on,
  onChange,
}: {
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className="ml-auto flex h-11 w-14 items-center justify-end"
    >
      <span
        className={`flex h-7 w-12 items-center rounded-full border p-0.5 transition-colors ${
          on ? "border-accent bg-accent" : "border-muted bg-transparent"
        }`}
      >
        <span
          className={`h-[22px] w-[22px] rounded-full transition-transform motion-reduce:transition-none ${
            on ? "translate-x-5 bg-surface" : "bg-muted"
          }`}
        />
      </span>
    </button>
  );
}

function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; className?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex gap-1 rounded-lg border border-border p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          aria-pressed={option.value === value}
          className={`min-h-9 flex-1 rounded-md px-1 text-xs transition-colors ${
            option.className ?? ""
          } ${
            option.value === value
              ? "bg-accent-soft text-accent"
              : "text-muted hover:text-foreground"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function Stepper({
  value,
  min,
  max,
  step,
  onChange,
  format,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  format: (value: number) => string;
}) {
  // ค่าทศนิยม (line-height) ต้องปัดกันเศษลอย เช่น 1.9999999
  const shift = (delta: number) =>
    onChange(Math.round(Math.min(max, Math.max(min, value + delta)) * 10) / 10);

  return (
    <div className="flex items-center gap-2">
      <StepButton label="ลด" onClick={() => shift(-step)} disabled={value <= min}>
        −
      </StepButton>
      <span aria-live="polite" className="flex-1 text-center text-sm tabular-nums">
        {format(value)}
      </span>
      <StepButton label="เพิ่ม" onClick={() => shift(step)} disabled={value >= max}>
        +
      </StepButton>
    </div>
  );
}

function StepButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="h-11 w-14 shrink-0 rounded-lg border border-border text-sm transition-colors hover:border-accent hover:text-accent disabled:opacity-40 disabled:hover:border-border disabled:hover:text-foreground"
    >
      {children}
    </button>
  );
}
