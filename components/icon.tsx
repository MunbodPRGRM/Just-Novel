/** ไอคอนเส้นชุดเดียวทั้งเว็บ — กรอบ 20×20 สีตามตัวอักษรรอบข้าง */
const PATHS = {
  back: "M12.5 4l-6 6 6 6",
  next: "M7.5 4l6 6-6 6",
  go: "M4 10h12M11 5l5 5-5 5",
  notes: "M5 3h10a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM7.5 7h5M7.5 10h5M7.5 13h3",
  pencil: "M4 16l.8-3.4L13 4.4a1.4 1.4 0 0 1 2 0l.6.6a1.4 1.4 0 0 1 0 2L7.4 15.2 4 16zM11.5 6l2.5 2.5",
  trash: "M4 6h12M8 6V4h4v2M5.5 6l.7 10.5h7.6L14.5 6M8.5 9v4.5M11.5 9v4.5",
  check: "M4.5 10.5l3.8 3.8 7.2-8",
  stop: "M6 6h8v8H6z",
  backup: "M3 4h14v4H3zM4.5 8v8.5h11V8M8 11.5h4",
  import: "M10 3v9M6.5 8.5L10 12l3.5-3.5M4 13v3.5h12V13",
  home: "M3.5 9.5L10 4l6.5 5.5M5.5 8v8h9V8M8.5 16v-4h3v4",
  list: "M7.5 5.5h9M7.5 10h9M7.5 14.5h9M3.5 5.5h.01M3.5 10h.01M3.5 14.5h.01",
  sort: "M6.5 4v12M3.5 13l3 3 3-3M13.5 16V4M10.5 7l3-3 3 3",
  filter: "M3.5 4.5h13l-5 6v5l-3-1.5v-3.5z",
  bookmark: "M5.5 3.5h9v13L10 13l-4.5 3.5z",
  clock: "M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM10 6.5V10l2.5 1.5",
  theme: "M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM10 3v14M12.5 4v12",
  sun: "M10 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM10 2.5v1.5M10 16v1.5M2.5 10H4M16 10h1.5M4.7 4.7l1 1M14.3 14.3l1 1M4.7 15.3l1-1M14.3 5.7l1-1",
  textSize: "M2.5 15.5L6 7l3.5 8.5M3.7 12.7h4.6M10.5 15.5L14 4l3.5 11.5M11.7 11.7h4.6",
  lineHeight: "M9 5h8M9 10h8M9 15h8M4.5 4v12M2.5 6l2-2 2 2M2.5 14l2 2 2-2",
  paragraphGap: "M3.5 3.5h13M3.5 6.5h9M3.5 13.5h13M3.5 16.5h9M10 9v2",
  margin: "M3 3.5v13M17 3.5v13M6 10h8M8 8l-2 2 2 2M12 8l2 2-2 2",
  font: "M4 5.5V4h12v1.5M10 4v12M8 16h4",
  tap: "M8 11V5a1.3 1.3 0 0 1 2.6 0v4.5l4 .9a1.5 1.5 0 0 1 1.1 1.7l-.7 4.4H9l-3.6-4.2a1.2 1.2 0 0 1 1.7-1.6z",
  awake: "M6 2.5h8a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1zM8.8 14.8h2.4",
  autoScroll: "M10 3.5v9M6.5 9l3.5 3.5L13.5 9M5 16.5h10",
} as const;

export type IconName = keyof typeof PATHS;

/** ตัวไอคอนไม่มีความหมายสำหรับโปรแกรมอ่านจอ — ปุ่มที่ใช้ต้องมี aria-label เอง */
export function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className={className}
      fill={name === "stop" ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
