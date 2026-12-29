import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChapterNav } from "@/components/chapter-nav";
import { ChapterReader } from "@/components/chapter-reader";
import { KeepAwake } from "@/components/keep-awake";
import { NotesButton } from "@/components/notes-panel";
import { ReaderBottomBar } from "@/components/reader-bottom-bar";
import { SiteHeader } from "@/components/site-header";
import { TimeLeft } from "@/components/time-left";
import { getChapter, getChapterNeighbours, getNovel, getNovelSlugs } from "@/lib/content";

type Props = { params: { slug: string; chapter: string } };

export function generateStaticParams() {
  return getNovelSlugs().flatMap((slug) => {
    const novel = getNovel(slug);
    return (novel?.chapters ?? []).map((chapter) => ({
      slug,
      chapter: chapter.id,
    }));
  });
}

export function generateMetadata({ params }: Props): Metadata {
  const novel = getNovel(params.slug);
  const chapter = getChapter(params.slug, decodeURIComponent(params.chapter));
  if (!novel || !chapter) return { title: "ไม่พบตอนนี้" };
  return { title: `${chapter.title} · ${novel.title}` };
}

export default function ChapterPage({ params }: Props) {
  // ตอนพิเศษมี id แบบ "51.5-1" จึงรับเป็นสตริงตรงๆ ไม่แปลงเป็นตัวเลข
  const id = decodeURIComponent(params.chapter);
  const novel = getNovel(params.slug);
  const chapter = getChapter(params.slug, id);
  if (!novel || !chapter) notFound();

  const { prev, next } = getChapterNeighbours(params.slug, id);

  return (
    <>
      <SiteHeader
        hideSettings
        back={{ href: `/novel/${novel.slug}`, label: "สารบัญ", icon: "list" }}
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
