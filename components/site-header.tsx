import Link from "next/link";
import { Icon, type IconName } from "@/components/icon";
import { ReadingSettings } from "@/components/reading-settings";

type Props = {
  /** ลิงก์ย้อนกลับทางซ้าย — หน้าแรกไม่ต้องมี, มี icon = แสดงไอคอนแทน label */
  back?: { href: string; label: string; icon?: IconName };
  /** ข้อความมุมขวา เช่น เวลาอ่านที่เหลือในตอน */
  aside?: React.ReactNode;
  /** ปุ่มเพิ่มเติมก่อนปุ่มตั้งค่า เช่น ปุ่มโน้ตในหน้าอ่าน */
  actions?: React.ReactNode;
  /** อยู่ในนิยายเรื่องไหน — ให้ปุ่มค้นหาเริ่มจากขอบเขตเรื่องนั้น */
  searchNovel?: string;
  /** ซ่อนปุ่มค้นหา (หน้าค้นหาเองไม่ต้องมี) */
  hideSearch?: boolean;
  /** ซ่อนปุ่มตั้งค่า — หน้าอ่านย้ายไปอยู่แถบล่างแล้ว (reader-bottom-bar.tsx) */
  hideSettings?: boolean;
};

/** แถบบนสุดที่ใช้ร่วมกันทุกหน้า — ติดขอบบนไว้เพื่อกดย้อนกลับได้ตลอดขณะอ่าน */
export function SiteHeader({ back, aside, actions, searchNovel, hideSearch, hideSettings }: Props) {
  const searchHref = searchNovel
    ? `/search?novel=${encodeURIComponent(searchNovel)}`
    : "/search";

  return (
    // data-chrome-bar: หน้าอ่านซ่อนแถบนี้ตอนเลื่อนอ่านได้ (lib/reader-chrome.ts) หน้าอื่นไม่มีผล
    <header
      data-chrome-bar="top"
      className="sticky top-0 z-10 border-b border-border bg-background/85 backdrop-blur"
    >
      <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-5">
        {back?.icon ? (
          <Link
            href={back.href}
            aria-label={back.label}
            title={back.label}
            className="-ml-2 mr-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:text-accent"
          >
            <Icon name={back.icon} className="h-6 w-6" />
          </Link>
        ) : back ? (
          <Link
            href={back.href}
            className="-ml-2 min-w-0 flex-1 truncate rounded px-2 py-3 text-sm text-muted transition-colors hover:text-accent"
          >
            ← {back.label}
          </Link>
        ) : (
          <Link
            href="/"
            className="-ml-2 min-w-0 flex-1 truncate rounded px-2 py-2.5 font-reading font-semibold"
          >
            Just Novel
          </Link>
        )}

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {aside ? (
            <span className="hidden text-xs tabular-nums text-muted xs:inline">{aside}</span>
          ) : null}
          {actions}
          {hideSearch ? null : (
            <Link
              href={searchHref}
              aria-label="ค้นหาเนื้อหา"
              title="ค้นหาเนื้อหา"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-border text-muted transition-colors hover:border-accent hover:text-accent"
            >
              <svg
                viewBox="0 0 20 20"
                aria-hidden="true"
                className="h-[18px] w-[18px]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              >
                <circle cx="9" cy="9" r="5.5" />
                <path d="M13 13l4 4" />
              </svg>
            </Link>
          )}
          {hideSettings ? null : <ReadingSettings />}
        </div>
      </div>
    </header>
  );
}
