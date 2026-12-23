// 公開ファイルの食いちがいを見つける（キャッシュ一覧の直し忘れなど）
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const version = read("version.js").match(/APP_VERSION = "(\d+\.\d+\.\d+)"/)?.[1];

test("sw.js のキャッシュ一覧が実際のファイルと一致する", () => {
  const listed = [...read("sw.js").matchAll(/^ {2}"\.\/(.*)",$/gm)].map((m) => m[1]).filter(Boolean);
  for (const path of listed) assert.ok(existsSync(new URL(path, root)), `${path} がない`);
  const needed = ["css", "js", "icons"].flatMap((dir) => readdirSync(new URL(dir, root)).map((f) => `${dir}/${f}`))
    .filter((path) => !path.endsWith(".DS_Store") && path !== "icons/icon.svg");
  for (const path of [...needed, "index.html", "version.js", "manifest.webmanifest"]) {
    assert.ok(listed.includes(path), `${path} が一覧にない`);
  }
});

test("CHANGELOG の先頭が version.js の番号と同じ", () => {
  assert.ok(version);
  assert.equal(read("CHANGELOG.md").match(/^## \[(.+?)\]/m)[1], version);
});

test("絶対パスと外部URLを使っていない", () => {
  for (const path of ["index.html", "css/style.css", "manifest.webmanifest", "sw.js"]) {
    assert.doesNotMatch(read(path), /(?:href|src)="\/|url\(\/|https?:\/\//, path);
  }
});
