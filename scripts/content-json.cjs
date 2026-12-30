/**
 * แปลงนิยายใน content/ เป็น JSON ให้แอปอ่าน:
 *   <out>/novels.json          เวลาที่ build + ข้อมูลเรื่อง + สารบัญทุกเรื่อง
 *   <out>/<slug>/<ตอน>.json    เนื้อหาทีละตอน
 *
 * ใช้ lib/content.ts กับ lib/markdown.ts ตัวจริง ลำดับย่อหน้าจึงตรงกับเว็บเสมอ
 * (ตำแหน่งอ่านกับไฮไลต์ผูกกับลำดับย่อหน้า)
 */
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const React = require("react");

// ให้ node โหลดไฟล์ .ts ของโปรเจกต์ได้ตรงๆ โดยไม่ต้องลงเครื่องมือเพิ่ม
require.extensions[".ts"] = (module, file) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  module._compile(outputText, file);
};

// React.cache มีเฉพาะในตัวที่มากับ Next — ที่นี่จำผลตาม argument เองก็พอ
React.cache ??= (fn) => {
  const saved = new Map();
  return (...args) => {
    const key = JSON.stringify(args);
    if (!saved.has(key)) saved.set(key, fn(...args));
    return saved.get(key);
  };
};

const { CONTENT_DIR, getAllNovels, getChapters } = require("../lib/content.ts");
const { hashText } = require("../lib/chapter-text.ts");

function writeContent(out) {
  const novels = getAllNovels().map((novel) => ({
    ...novel,
    chapters: novel.chapters.map(({ id, isExtra, title, charCount, file }) => ({
      id,
      isExtra,
      title,
      charCount,
      file,
      // แอปใช้เทียบกับตอนใน zip ว่าเปลี่ยนไหม
      hash: hashText(fs.readFileSync(path.join(CONTENT_DIR, novel.slug, file), "utf8")),
    })),
  }));

  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "novels.json"), JSON.stringify({ builtAt: Date.now(), novels }));

  let count = 0;
  for (const { slug } of novels) {
    fs.mkdirSync(path.join(out, slug), { recursive: true });
    for (const chapter of getChapters(slug)) {
      fs.writeFileSync(path.join(out, slug, `${chapter.id}.json`), JSON.stringify(chapter.blocks));
      count += 1;
    }
  }
  return { novels: novels.length, chapters: count };
}

module.exports = { writeContent };
