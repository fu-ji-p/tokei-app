// オフライン対応と更新。バージョン番号は version.js だけに書く
importScripts("./version.js");

const PREFIX = "tokei-app-";
const CACHE = `${PREFIX}v${self.APP_VERSION}`;

// ファイルを追加・改名・削除したら、必ずこの一覧も直す（npm test で照合している）
const FILES = [
  "./",
  "./index.html",
  "./version.js",
  "./manifest.webmanifest",
  "./css/style.css",
  "./js/app.js",
  "./js/audio.js",
  "./js/clock.js",
  "./js/pwa.js",
  "./js/quiz.js",
  "./js/storage.js",
  "./js/time.js",
  "./icons/apple-touch-icon.png",
  "./icons/favicon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
];

self.addEventListener("install", (event) => {
  // cache: "reload" で、HTTPキャッシュに残った古いファイルを拾わないようにする
  event.waitUntil(caches.open(CACHE).then((cache) =>
    cache.addAll(FILES.map((url) => new Request(url, { cache: "reload" })))));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE).map((key) => caches.delete(key)),
  )));
});

// 自動では切り替えない。「あたらしく なったよ！」が押されたときだけ切り替える
self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    try {
      return await fetch(request);
    } catch (error) {
      if (request.mode === "navigate") return cache.match("./index.html");
      throw error;
    }
  })());
});
