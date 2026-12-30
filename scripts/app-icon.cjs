/**
 * สร้างไอคอนแอปทุกขนาดจาก assets/icon.png (สี่เหลี่ยมจัตุรัส 512px ขึ้นไป)
 * คืน false ถ้ายังไม่มีไฟล์
 */
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const root = path.join(__dirname, "..");
const source = path.join(root, "assets", "icon.png");
const res = path.join(root, "android", "app", "src", "main", "res");

/** ความละเอียดจอ → กี่พิกเซลต่อ 1dp */
const DENSITY = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

/** สีเฉลี่ยของขอบภาพ ไว้ถมรอบไอคอน — ขอบโปร่งใสใช้สีพื้นของแอป */
async function edgeColor(image) {
  const size = 32;
  const data = await image.clone().resize(size, size).ensureAlpha().raw().toBuffer();
  const sum = [0, 0, 0];
  let count = 0;
  for (let i = 0; i < size * size; i += 1) {
    const x = i % size;
    const y = Math.floor(i / size);
    if (x > 0 && y > 0 && x < size - 1 && y < size - 1) continue;
    if (data[i * 4 + 3] < 250) continue;
    for (let c = 0; c < 3; c += 1) sum[c] += data[i * 4 + c];
    count += 1;
  }
  if (count < size * 2) return "#FAF8F4";
  return `#${sum.map((value) => Math.round(value / count).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

async function writeIcons() {
  if (!fs.existsSync(source)) return false;
  const image = sharp(source);
  const { width, height } = await image.metadata();
  if (width !== height || width < 512) {
    throw new Error(`assets/icon.png ต้องเป็นสี่เหลี่ยมจัตุรัส 512px ขึ้นไป (ตอนนี้ ${width}×${height})`);
  }
  const color = await edgeColor(image);

  for (const [name, scale] of Object.entries(DENSITY)) {
    const dir = path.join(res, `mipmap-${name}`);
    // ไอคอนแบบปรับรูปทรง: ผืน 108dp แต่เครื่องแสดงแค่ 72dp ตรงกลาง — ภาพจึงวางที่ 72dp พอดี
    const inner = 72 * scale;
    const pad = 18 * scale;
    await image
      .clone()
      .resize(inner, inner)
      .extend({ top: pad, bottom: pad, left: pad, right: pad, background: CLEAR })
      .png()
      .toFile(path.join(dir, "ic_launcher_foreground.png"));

    // Android 7 ลงไปไม่มีแบบปรับรูปทรง
    const size = 48 * scale;
    const flat = await image.clone().resize(size, size).flatten({ background: color }).png().toBuffer();
    await fs.promises.writeFile(path.join(dir, "ic_launcher.png"), flat);
    const circle = Buffer.from(`<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}"/></svg>`);
    await sharp(flat)
      .ensureAlpha()
      .composite([{ input: circle, blend: "dest-in" }])
      .png()
      .toFile(path.join(dir, "ic_launcher_round.png"));
  }

  fs.writeFileSync(
    path.join(res, "values", "ic_launcher_background.xml"),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${color}</color>\n</resources>\n`,
  );
  return true;
}

module.exports = { writeIcons };
