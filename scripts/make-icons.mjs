// icons/icon.svg からPNGと favicon.svg を作る。使い方: node scripts/make-icons.mjs
// 書き出しに Google Chrome を使う（場所は環境変数 CHROME で変えられる）
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const at = (name) => fileURLToPath(new URL(`../icons/${name}`, import.meta.url));
const rounded = readFileSync(at("icon.svg"), "utf8");
// 端まで塗った版。時計は中央80%の円に収まる大きさなので、マスク用にもそのまま使える
const square = rounded.replace(/ rx="\d+"/, "");

const work = mkdtempSync(join(tmpdir(), "icons-"));
for (const [name, size, svg] of [
  ["icon-192.png", 192, rounded],
  ["icon-512.png", 512, rounded],
  ["icon-maskable-512.png", 512, square],
  ["apple-touch-icon.png", 180, square],
]) {
  const page = join(work, "icon.html");
  writeFileSync(page, `<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  execFileSync(CHROME, [
    "--headless", "--hide-scrollbars", "--force-device-scale-factor=1", `--user-data-dir=${join(work, "profile")}`,
    "--default-background-color=00000000", `--window-size=${size},${size}`, `--screenshot=${at(name)}`, `file://${page}`,
  ], { stdio: "ignore", timeout: 60000 });
  console.log(name);
}
rmSync(work, { recursive: true, force: true });
copyFileSync(at("icon.svg"), at("favicon.svg"));
