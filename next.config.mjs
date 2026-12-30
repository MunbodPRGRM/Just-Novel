/**
 * build แอป Android (`npm run app:build`) ใช้โค้ดชุดเดียวกับเว็บ ต่างกันที่:
 * - เห็นเฉพาะ route ที่ลงท้าย .app.tsx — หน้าเว็บปกติ (1,500+ หน้า) ไม่ถูก build ไปด้วย
 * - export เป็นไฟล์ static ไม่มี server จึงย่อรูปตอน request ไม่ได้
 */
const isApp = process.env.APP_BUILD === "1";

/** @type {import('next').NextConfig} */
const webConfig = {
  experimental: {
    /*
      หน้าอื่นอ่านไฟล์ .md ตอน build (static) แต่ /search อ่านตอน request
      — path ถูกประกอบขึ้นตอนรัน Next จึงมองไม่เห็นว่าต้องแพ็กโฟลเดอร์ content/
      ไปด้วย ต้องบอกตรงๆ ไม่งั้นบน Vercel จะค้นแล้วไม่เจออะไรเลย
    */
    outputFileTracingIncludes: {
      "/search": ["./content/**/*"],
    },
  },
};

/** @type {import('next').NextConfig} */
const appConfig = {
  output: "export",
  distDir: "app-dist",
  // ต้องมีอย่างน้อยสองตัว — ใส่ตัวเดียว Next 14 อ่านเป็นข้อความแล้ว build พัง
  pageExtensions: ["app.tsx", "app.ts"],
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_APP: "1" },
};

export default isApp ? appConfig : webConfig;
