// サービスワーカーの登録、更新のお知らせ、ホーム画面への追加
let installPrompt = null;
let onInstallChange = () => {};

export const isInstalled = () =>
  matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  onInstallChange();
});
window.addEventListener("appinstalled", () => {
  installPrompt = null;
  onInstallChange();
});

export const canInstall = () => installPrompt !== null;
export function watchInstall(callback) { onInstallChange = callback; }
export async function install() {
  const prompt = installPrompt;
  installPrompt = null; // prompt() は1回しか使えない
  await prompt?.prompt();
  onInstallChange();
}

/**
 * 新しいバージョンの準備ができたら onReady(apply) を呼ぶ。apply() で切り替えて再読み込みする
 */
export async function watchUpdates(onReady) {
  if (!("serviceWorker" in navigator)) return;
  let reloaded = false;
  const reload = () => {
    if (reloaded) return;
    reloaded = true;
    location.reload();
  };
  const announce = (worker) => onReady(() => {
    navigator.serviceWorker.addEventListener("controllerchange", reload);
    worker.addEventListener("statechange", () => { if (worker.state === "activated") reload(); });
    if (worker.state === "activated") reload();
    else worker.postMessage("SKIP_WAITING");
  });

  try {
    // updateViaCache: version.js の変更を、HTTPキャッシュに邪魔されずに見つける
    const registration = await navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" });
    const check = () => {
      if (registration.waiting && registration.active) announce(registration.waiting);
    };
    registration.addEventListener("updatefound", () => {
      registration.installing?.addEventListener("statechange", check);
    });
    check();
    const update = () => registration.update().catch(() => {}); // オフラインなら次の機会に
    update();
    document.addEventListener("visibilitychange", () => { if (!document.hidden) update(); });
  } catch { /* 登録できない環境では、オフライン対応なしで動かす */ }
}
