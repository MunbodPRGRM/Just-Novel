"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SearchView } from "@/components/views/search-view";
import type { AppNovel } from "@/lib/app-data";
import { searchApp } from "@/lib/app-search";
import { searchHref } from "@/lib/routes";
import { normalizeQuery, type SearchResult } from "@/lib/search-core";

/** ผลล่าสุด — เปิดตอนจากผลค้นหาแล้วย้อนกลับมา ไม่ต้องค้นใหม่ */
let last: { key: string; novels: AppNovel[]; result: SearchResult } | null = null;

type Props = { novels: AppNovel[]; slug: string | null; rawQuery: string };

/** หน้าค้นหาของแอป — ต้องใส่ key ตามคำค้น เพราะ state เริ่มจากคำค้นนั้น */
export function SearchScreen({ novels, slug, rawQuery }: Props) {
  const router = useRouter();
  const query = normalizeQuery(rawQuery);
  const scope = novels.find((novel) => novel.slug === slug) ?? null;
  const key = `${scope?.slug ?? ""}/${query}`;

  const [result, setResult] = useState<SearchResult | null>(() =>
    last?.key === key && last.novels === novels ? last.result : null,
  );
  const [percent, setPercent] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (query === "" || (last?.key === key && last.novels === novels)) return;
    const stop = new AbortController();
    searchApp(query, scope ? [scope] : novels, stop.signal, (ratio) =>
      setPercent(Math.round(ratio * 100)),
    ).then(
      (found) => {
        last = { key, novels, result: found };
        setResult(found);
      },
      (error) => {
        if (stop.signal.aborted) return;
        console.error(error);
        setFailed(true);
      },
    );
    return () => stop.abort();
  }, [key, novels, query, scope]);

  return (
    <SearchView
      novels={novels}
      scope={scope}
      query={query}
      result={result}
      status={failed ? "ค้นหาไม่สำเร็จ ลองใหม่อีกครั้ง" : `กำลังค้นหา… ${percent}%`}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        // ปิดแป้นพิมพ์ ไม่ให้บังผลค้นหา
        (document.activeElement as HTMLElement | null)?.blur();
        router.replace(
          searchHref(String(data.get("novel") ?? ""), normalizeQuery(String(data.get("q") ?? ""))),
        );
      }}
    />
  );
}
