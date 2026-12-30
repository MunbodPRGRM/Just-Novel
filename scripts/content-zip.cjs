/**
 * รวมนิยายเป็น zip สำหรับปุ่ม "นำเข้านิยาย" ในแอป (ไม่ต้อง build แอปใหม่)
 *   npm run app:zip                    ทุกเรื่อง — แอปข้ามตอนที่มีอยู่แล้วเอง
 *   npm run app:zip -- seireishi ...   เฉพาะบางเรื่อง
 */
const fs = require("node:fs");
const path = require("node:path");
const { zipSync } = require("fflate");

const root = path.join(__dirname, "..");
const content = path.join(root, "content");
const all = fs.readdirSync(content).filter((slug) => fs.existsSync(path.join(content, slug, "novel.json")));
const wanted = process.argv.slice(2);
const unknown = wanted.filter((slug) => !all.includes(slug));
if (unknown.length > 0) {
  console.error(`ไม่มีเรื่อง: ${unknown.join(", ")}\nที่มี: ${all.join(", ")}`);
  process.exit(1);
}

const files = {};
let chapters = 0;
for (const slug of wanted.length > 0 ? wanted : all) {
  const dir = path.join(content, slug);
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith(".md") && file !== "novel.json") continue;
    files[`${slug}/${file}`] = fs.readFileSync(path.join(dir, file));
    if (file.endsWith(".md")) chapters += 1;
  }
  const { cover } = JSON.parse(fs.readFileSync(path.join(dir, "novel.json"), "utf8"));
  const image = cover && path.join(root, "public", cover);
  if (image && fs.existsSync(image)) files[`${slug}/${path.basename(image)}`] = fs.readFileSync(image);
}

const out = path.join(root, "JustNovel-content.zip");
fs.writeFileSync(out, zipSync(files));
console.log(`เสร็จ: ${out} (${chapters} ตอน, ${(fs.statSync(out).size / 1024 ** 2).toFixed(1)} MB)`);
