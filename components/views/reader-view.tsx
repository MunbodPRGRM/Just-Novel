import { ChapterNav } from "@/components/chapter-nav";
import { ChapterReader } from "@/components/chapter-reader";
import { KeepAwake } from "@/components/keep-awake";
import { NotesButton } from "@/components/notes-panel";
import { ReaderBottomBar } from "@/components/reader-bottom-bar";
import { SiteHeader } from "@/components/site-header";
import { TimeLeft } from "@/components/time-left";
import type { Chapter, ChapterSummary, Novel } from "@/lib/content";
import { novelHref } from "@/lib/routes";

type Props = {
  novel: Novel;
  chapter: Pick<Chapter, "id" | "title" | "charCount" | "blocks">;
  prev: ChapterSummary | null;
  next: ChapterSummary | null;
};

/** หน้าอ่าน — ใช้ทั้งเว็บและแอป */
export function ReaderView({ novel, chapter, prev, next }: Props) {
  return (
    <>
      <SiteHeader
        hideSettings
        back={{ href: novelHref(novel.slug), label: "สารบัญ", icon: "list" }}
        aside={<TimeLeft charCount={chapter.charCount} />}
        searchNovel={novel.slug}
        actions={
          <NotesButton
            novelSlug={novel.slug}
            chapters={novel.chapters.map(({ id, title }) => ({ id, title }))}
            currentChapter={chapter.id}
          />
        }
      />

      {/* เว้นท้ายให้พ้นแถบล่าง (ReaderBottomBar) ตอนเลื่อนสุดแล้วแถบโผล่ */}
      <main className="reading-page mx-auto max-w-2xl pb-[calc(6rem+env(safe-area-inset-bottom))] pt-6 sm:pt-8">
        <article>
          <h1 className="font-reading text-lg font-semibold leading-snug sm:text-xl">
            {chapter.title}
          </h1>
          <p className="mt-1.5 line-clamp-1 text-xs text-muted">{novel.title}</p>

          <ChapterReader
            novelSlug={novel.slug}
            chapterId={chapter.id}
            blocks={chapter.blocks}
          />
        </article>

        <ChapterNav
          novelSlug={novel.slug}
          currentId={chapter.id}
          prev={prev}
          next={next}
        />
      </main>

      <KeepAwake />
      <ReaderBottomBar
        novelSlug={novel.slug}
        currentId={chapter.id}
        chapters={novel.chapters.map(({ id, title, isExtra }) => ({ id, title, isExtra }))}
        prev={prev}
        next={next}
      />
    </>
  );
}
