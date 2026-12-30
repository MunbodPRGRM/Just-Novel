/**
 * build แอป Android ครบทุกขั้น: เว็บ static → เนื้อหา JSON → คัดลอกเข้าโปรเจกต์ Android → .apk
 *   npm run app:release          ได้ JustNovel.apk ตัวจริง เซ็นด้วยกุญแจใน android/keystore.properties
 *   npm run app:build            ได้ JustNovel-test.apk ลงแยกจากตัวจริงได้ ไว้ลองของใหม่
 *   npm run app:build -- --web   หยุดแค่ app-dist/ (ไม่ต้องมี Android SDK)
 * วางไอคอนที่ assets/icon.png (ดู scripts/app-icon.cjs)
 */
const { execSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const run = (command, options = {}) =>
  execSync(command, { cwd: root, stdio: "inherit", ...options, env: { ...process.env, ...options.env } });

const release = process.argv.includes("--release");
if (release && !fs.existsSync(path.join(root, "android", "keystore.properties"))) {
  // สร้างใหม่ให้เองไม่ได้ — กุญแจคนละอันลงทับแอปเดิมไม่ได้ ต้องถอนแอปซึ่งข้อมูลจะหาย
  console.error("ไม่พบ android/keystore.properties — เอากุญแจเซ็นแอปที่สำรองไว้มาวางก่อน");
  process.exit(1);
}

run("npx next build", { env: { APP_BUILD: "1" } });

const { writeContent } = require("./content-json.cjs");
const { writeIcons } = require("./app-icon.cjs");
const total = writeContent(path.join(root, "app-dist", "data"));
console.log(`เนื้อหา: ${total.novels} เรื่อง ${total.chapters} ตอน`);

async function buildApk() {
  const hasIcon = await writeIcons();
  if (!hasIcon) console.warn("ไม่มี assets/icon.png — ใช้ไอคอนที่มีอยู่ในโปรเจกต์ Android");
  run("npx cap sync android");

  const env = {};
  // ไดรฟ์ C ของเครื่องนี้ใกล้เต็ม — เก็บไลบรารีของ Gradle ไว้ไดรฟ์ D
  if (!process.env.GRADLE_USER_HOME && process.platform === "win32" && fs.existsSync("D:/")) {
    env.GRADLE_USER_HOME = "D:/gradle-cache";
  }
  if (!process.env.ANDROID_HOME && process.env.LOCALAPPDATA) {
    env.ANDROID_HOME = path.join(process.env.LOCALAPPDATA, "Android", "Sdk");
  }
  const gradle = process.platform === "win32" ? ".\\gradlew.bat" : "./gradlew";
  // Android ยอมให้ลงทับเมื่อเลขรุ่นไม่ถอยหลัง — ใช้เวลา build จึงไม่ต้องจำไปแก้เอง
  const now = new Date();
  const version = `-PappVersionCode=${Math.floor(now / 60000)} -PappVersionName=${now.getFullYear()}.${now.getMonth() + 1}.${now.getDate()}`;
  const type = release ? "release" : "debug";
  run(`${gradle} ${release ? "assembleRelease" : "assembleDebug"} ${version} --console=plain -q`, { cwd: path.join(root, "android"), env });

  const apk = path.join(root, release ? "JustNovel.apk" : "JustNovel-test.apk");
  fs.copyFileSync(path.join(root, `android/app/build/outputs/apk/${type}/app-${type}.apk`), apk);
  console.log(`เสร็จ: ${apk} (${(fs.statSync(apk).size / 1024 ** 2).toFixed(1)} MB)`);
}

if (!process.argv.includes("--web")) {
  buildApk().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
