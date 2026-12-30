"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { memo, useEffect, useRef, useState } from "react";
import { ImportButton } from "@/components/native/import-button";
import { useBackButton, useSystemBars } from "@/components/native/use-native";
import { SearchScreen } from "@/components/native/search-screen";
import { SiteHeader } from "@/components/site-header";
import { HomeView } from "@/components/views/home-view";
import { NovelView } from "@/components/views/novel-view";
import { ReaderView } from "@/components/views/reader-view";
import { loadChapter, loadNovels, peekChapter, peekNovels, type AppNovel } from "@/lib/app-data";
import type { Novel } from "@/lib/content";
import type { Block } from "@/lib/markdown";
import { chapterHref, novelHref } from "@/lib/routes";

/** สารบัญเก็บ state ไว้เอง (ช่วงที่กาง) — ไม่ให้เรนเดอร์ใหม่ตามตัวแม่โดยไม่จำเป็น */
const Contents = memo(NovelView);

/** ทั้งแอปอยู่ในหน้าเดียว: ไม่มีพารามิเตอร์ = คลัง, ?novel = หน้าเรื่อง, ?novel&chapter = หน้าอ่าน, ?search = ค้นหา */
export function AppRoot() {
  const router = useRouter();
  const params = useSearchParams();
  const slug = params.get("novel");
  const chapterId = params.get("chapter");
  const searching = params.has("search");

  const [novels, setNovels] = useState<AppNovel[] | null>(peekNovels);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    loadNovels().then(setNovels, () => setFailed(true));
  }, []);

  useSystemBars();
  // ปุ่มย้อนกลับไล่ขึ้นตามชั้น (ตอน → สารบัญ → คลัง → ออก) ไม่ใช่ย้อนประวัติ
  // อ่านรวด 20 ตอนแล้วกดย้อน จะได้ไม่ต้องไล่กลับทีละตอน
  // ยกเว้นตอนที่เพิ่งเปิดจากผลค้นหา — ย้อนกลับไปดูผลอื่นต่อได้
  const place = `${searching}/${slug}/${chapterId}`;
  const visit = useRef({ place: "", searching: false, fromSearch: false });
  useEffect(() => {
    if (visit.current.place === place) return;
    visit.current = { place, searching, fromSearch: visit.current.searching && chapterId !== null };
  }, [place, searching, chapterId]);

  useBackButton(() => {
    if (visit.current.fromSearch) {
      router.back();
      return true;
    }
    if (searching) {
      router.replace(slug ? novelHref(slug) : "/");
      return true;
    }
    if (!slug) return false;
    router.replace(chapterId ? novelHref(slug) : "/");
    return true;
  });

  if (failed) return <Message text="เปิดคลังนิยายในแอปไม่ได้ ลองติดตั้งแอปใหม่" />;
  if (!novels) return null;
  if (searching) {
    const query = params.get("q") ?? "";
    return (
      <SearchScreen key={`${slug ?? ""}/${query}`} novels={novels} slug={slug} rawQuery={query} />
    );
  }
  if (!slug) {
    return (
      <HomeView
        novels={novels}
        actions={<ImportButton novels={novels} onChange={setNovels} />}
      />
    );
  }

  const novel = novels.find((item) => item.slug === slug);
  if (!novel) return <Message text="ไม่พบเรื่องนี้" />;
  if (!chapterId) return <Contents key={slug} novel={novel} />;
  return (
    <ReaderScreen
      key={`${slug}/${chapterId}`}
      novel={novel}
      chapterId={chapterId}
      target={params.get("block")}
    />
  );
}

function ReaderScreen({
  novel,
  chapterId,
  target,
}: {
  novel: Novel;
  chapterId: string;
  /** ย่อหน้าที่ต้องกระโดดไป */
  target: string | null;
}) {
  const at = novel.chapters.findIndex((chapter) => chapter.id === chapterId);
  const next = novel.chapters[at + 1] ?? null;
  const nextId = at === -1 ? undefined : next?.id;

  const [blocks, setBlocks] = useState<Block[] | null>(() => peekChapter(novel.slug, chapterId));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let left = false;
    loadChapter(novel.slug, chapterId).then(
      (loaded) => {
        if (left) return;
        setBlocks(loaded);
        // โหลดตอนถัดไปรอไว้ กดแล้วเปิดทันที
        if (nextId) loadChapter(novel.slug, nextId).catch(() => {});
      },
      () => {
        if (!left) setFailed(true);
      },
    );
    return () => {
      left = true;
    };
  }, [novel.slug, chapterId, nextId]);

  // ลิงก์ไปย่อหน้า (ผลค้นหา/แผงโน้ต) — เบราว์เซอร์ไม่กระโดดให้ เพราะแอปไม่ได้ใช้ #hash
  const ready = blocks !== null;
  useEffect(() => {
    if (!ready || target === null) return;
    document.getElementById(`block-${target}`)?.scrollIntoView({ block: "start" });
    // ChapterReader ฟัง hashchange เพื่อกระพริบย่อหน้า
    window.dispatchEvent(new Event("hashchange"));
    // ใช้แล้วเอาออก กดโน้ตเดิมซ้ำจะได้กระโดดอีก
    window.history.replaceState(null, "", chapterHref(novel.slug, chapterId));
  }, [ready, target, novel.slug, chapterId]);

  if (at === -1 || failed) return <Message text="ไม่พบตอนนี้" back={novel} />;
  if (!blocks) return null;

  const { id, title, charCount } = novel.chapters[at];
  return (
    <ReaderView
      novel={novel}
      chapter={{ id, title, charCount, blocks }}
      prev={novel.chapters[at - 1] ?? null}
      next={next}
    />
  );
}

function Message({ text, back }: { text: string; back?: Novel }) {
  return (
    <>
      <SiteHeader
        back={
          back
            ? { href: novelHref(back.slug), label: "สารบัญ", icon: "list" }
            : { href: "/", label: "คลังนิยาย", icon: "home" }
        }
      />
      <p className="px-6 py-24 text-center text-sm text-muted">{text}</p>
    </>
  );
}
