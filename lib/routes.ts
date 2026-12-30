/**
 * ที่อยู่ของแต่ละหน้า — เว็บกับแอปใช้คนละแบบ ลิงก์ทุกจุดจึงต้องมาจากไฟล์นี้
 *
 * เว็บ: หนึ่งตอนหนึ่งหน้า static (/novel/<slug>/<ตอน>)
 * แอป: มีหน้าเดียว อ่านพารามิเตอร์แล้วโหลดเนื้อหาจากเครื่อง (components/native/app-root.tsx)
 *   ตอนที่นำเข้าทีหลังไม่มีหน้า static รออยู่ จึงใช้แบบเว็บไม่ได้
 */
export const IS_APP = process.env.NEXT_PUBLIC_APP === "1";

export function novelHref(slug: string) {
  return IS_APP ? `/?novel=${encodeURIComponent(slug)}` : `/novel/${slug}`;
}

export function searchHref(slug?: string, query?: string) {
  const params = new URLSearchParams();
  if (IS_APP) params.set("search", "1");
  if (slug) params.set("novel", slug);
  if (query) params.set("q", query);
  const text = params.toString();
  return `${IS_APP ? "/" : "/search"}${text ? `?${text}` : ""}`;
}

export function chapterHref(slug: string, id: string, block?: number) {
  if (IS_APP) {
    // แอปใช้ &block= แทน #block- เพราะ router ของ Next ทำ hash หายเมื่อเปลี่ยนแค่พารามิเตอร์
    const at = block === undefined ? "" : `&block=${block}`;
    return `/?novel=${encodeURIComponent(slug)}&chapter=${encodeURIComponent(id)}${at}`;
  }
  return `/novel/${slug}/${id}${block === undefined ? "" : `#block-${block}`}`;
}

/** id ของย่อหน้าที่ลิงก์ปัจจุบันชี้ไป ("block-N") — "" ถ้าไม่ได้ชี้ (เรียกได้เฉพาะในเบราว์เซอร์) */
export function linkedBlockId() {
  if (!IS_APP) return window.location.hash.slice(1);
  const block = new URLSearchParams(window.location.search).get("block");
  return block === null ? "" : `block-${block}`;
}
