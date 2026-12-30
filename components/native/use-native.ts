"use client";

import { App } from "@capacitor/app";
import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { useEffect, useRef } from "react";
import { isDarkTheme, prefsStore, resolveTheme } from "@/lib/prefs";
import { useLocalStore } from "@/lib/storage";

/** สีไอคอนนาฬิกา/แบต ให้ตัดกับธีมของแอป (ไม่ใช่ธีมของเครื่อง) */
export function useSystemBars() {
  const { theme } = useLocalStore(prefsStore);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const apply = () => {
      const dark = isDarkTheme(resolveTheme(theme));
      void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light });
    };

    apply();
    if (theme !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);
}

/** แผ่น/กล่องที่เปิดค้างอยู่ — ทุกตัวปิดด้วย Esc อยู่แล้ว */
const OPEN_LAYER = '[role="dialog"], .floating-panel, header [aria-expanded="true"]';

/** ปุ่มย้อนกลับของ Android: ปิดแผ่นที่เปิดอยู่ก่อน แล้วค่อย `goUp` (คืน false = อยู่ชั้นบนสุด ออกจากแอป) */
export function useBackButton(goUp: () => boolean) {
  const goUpRef = useRef(goUp);
  goUpRef.current = goUp;

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = App.addListener("backButton", () => {
      if (document.querySelector(OPEN_LAYER)) {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return;
      }
      // ย่อแอปแทนการปิด — กลับมาแล้วอยู่ที่เดิม
      if (!goUpRef.current()) void App.minimizeApp();
    });
    return () => {
      void handle.then((listener) => listener.remove());
    };
  }, []);
}
