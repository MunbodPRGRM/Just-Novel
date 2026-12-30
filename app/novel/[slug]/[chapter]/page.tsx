import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReaderView } from "@/components/views/reader-view";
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

  return <ReaderView novel={novel} chapter={chapter} prev={prev} next={next} />;
}
