import { HomeView } from "@/components/views/home-view";
import { getAllNovels } from "@/lib/content";

export default function HomePage() {
  return <HomeView novels={getAllNovels()} />;
}
