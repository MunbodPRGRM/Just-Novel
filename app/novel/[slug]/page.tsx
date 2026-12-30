import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NovelView } from "@/components/views/novel-view";
import { getNovel, getNovelSlugs } from "@/lib/content";

type Props = { params: { slug: string } };

export function generateStaticParams() {
  return getNovelSlugs().map((slug) => ({ slug }));
}

export function generateMetadata({ params }: Props): Metadata {
  const novel = getNovel(params.slug);
  if (!novel) return { title: "ไม่พบนิยาย" };
  return { title: novel.title, description: novel.synopsis };
}

export default function NovelPage({ params }: Props) {
  const novel = getNovel(params.slug);
  if (!novel) notFound();

  return <NovelView novel={novel} />;
}
