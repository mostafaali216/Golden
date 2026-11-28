// يجهّز مشروع أندرويد: يضيف المنصة، الصلاحيات، وأيقونة Golden. يُشغَّل بعد sync-web.
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, rmSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const here = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const run = c => execSync(c, { cwd: here, stdio: "inherit" });
if (!existsSync(resolve(here, "android"))) run("npx cap add android");
run("npx cap sync android");
// الصلاحيات
const mf = resolve(here, "android/app/src/main/AndroidManifest.xml");
let x = readFileSync(mf, "utf8");
for (const p of ["INTERNET", "RECORD_AUDIO", "CAMERA", "MODIFY_AUDIO_SETTINGS", "POST_NOTIFICATIONS", "VIBRATE"]) {
  const line = `<uses-permission android:name="android.permission.${p}" />`;
  if (!x.includes(line)) x = x.replace("</manifest>", `    ${line}\n</manifest>`);
}
if (!x.includes('android:label="Golden"')) x = x.replace(/(<application[^>]*?)android:label="[^"]*"/, '$1android:label="Golden"');
writeFileSync(mf, x);
// الأيقونة (من assets/golden-logo.png عبر الأيقونات المولدة)
const res = resolve(here, "android/app/src/main/res");
const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
let sharp = null; try { sharp = (await import("sharp")).default; } catch {}
const src = resolve(here, "../../assets/golden-logo.png");
if (sharp) {
  for (const [d, s] of Object.entries(sizes)) {
    const dir = resolve(res, `mipmap-${d}`); mkdirSync(dir, { recursive: true });
    for (const n of ["ic_launcher.png", "ic_launcher_round.png", "ic_launcher_foreground.png"]) await sharp(src).resize(n.includes("foreground") ? Math.round(s * 2.25) : s, n.includes("foreground") ? Math.round(s * 2.25) : s, { fit: "contain", background: { r: 11, g: 27, b: 58, alpha: 1 } }).png().toFile(resolve(dir, n));
  }
  // احذف أيقونات adaptive الافتراضية حتى تظهر أيقونة Golden
  rmSync(resolve(res, "mipmap-anydpi-v26"), { recursive: true, force: true });
  console.log("Golden launcher icons written");
} else console.warn("sharp غير مثبت: ستبقى الأيقونة الافتراضية (npm i sharp)");
