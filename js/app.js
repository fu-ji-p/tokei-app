// 起動・画面切り替え・設定画面
import { playEffect, speak, stopSpeaking, unlockAudio } from "./audio.js";
import { createClock } from "./clock.js";
import { canInstall, install, isInstalled, watchInstall, watchUpdates } from "./pwa.js";
import { startQuiz, timeHtml } from "./quiz.js";
import { saved, save } from "./storage.js";
import { ROUND_LENGTH, makeTime, starReading, timeReading } from "./time.js";

const $ = (selector) => document.querySelector(selector);
const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const GAMES = ["free", "read", "match"];
const FREE_LEVEL = 3; // 「うごかしてみよう」は、設定のレベルによらず5分きざみで動かせる

const view = {
  prompt: $("#prompt"),
  controls: $("#controls"),
  stage: $("#stage"),
  setProgress(done) {
    const dots = $("#dots");
    dots.innerHTML = Array.from({ length: ROUND_LENGTH }, (_, i) => `<i class="${i < done ? "on" : ""}"></i>`).join("");
  },
};

let current = "home";
let quiz = null;
let leaving = false;

// ---- 画面切り替え ----

function render(screen) {
  quiz?.stop();
  quiz = null;
  stopSpeaking();
  leaving = false;
  current = screen;
  const section = GAMES.includes(screen) ? "play" : screen;
  for (const element of document.querySelectorAll(".screen")) element.hidden = element.id !== section;
  document.body.dataset.screen = screen;
  if (screen === "home") renderHome();
  else if (screen === "parents") renderParents();
  else if (GAMES.includes(screen)) startGame(screen);
}

function open(screen) {
  if (current !== "home") return;
  history.pushState({ screen }, "");
  render(screen);
}

/** ブラウザの「戻る」と同じ動きでホームへ */
function goHome() {
  if (current === "home" || leaving) return;
  leaving = true;
  history.back();
}

window.addEventListener("popstate", (event) => {
  $("#confirm").close();
  render(event.state?.screen ?? "home");
});

// ---- ホーム ----

function renderHome() {
  $("#star-total").textContent = saved.stars;
}

// 歯車は2秒の長押しでだけ開く
{
  const HOLD = 2000;
  const gear = $("#gear");
  let timer = null;
  const start = () => {
    if (timer) return;
    gear.classList.add("holding");
    timer = setTimeout(() => { cancel(); open("parents"); }, HOLD);
  };
  const cancel = () => {
    clearTimeout(timer);
    timer = null;
    gear.classList.remove("holding");
  };
  gear.addEventListener("pointerdown", start);
  for (const type of ["pointerup", "pointercancel", "pointerleave", "blur"]) gear.addEventListener(type, cancel);
  gear.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") start(); });
  gear.addEventListener("keyup", cancel);
}

// ---- あそび ----

function startGame(mode) {
  const level = mode === "free" ? FREE_LEVEL : saved.level;
  $("#play").dataset.mode = mode;
  view.stage.className = "stage";
  view.controls.replaceChildren();
  $("#dots").hidden = mode === "free";
  $("#replay").hidden = mode === "free" || !saved.voice;
  $("#legend-minute").hidden = level === 1;

  if (mode === "free") return startFree(level);
  const clock = createClock($("#clock"), { level, showMinuteNumbers: saved.minuteNumbers });
  quiz = startQuiz({ mode, level, clock, view, onFinish: (stars) => showResult(mode, stars) });
}

function startFree(level) {
  const show = (time) => {
    view.prompt.className = "prompt";
    view.prompt.innerHTML = timeHtml(time, level);
  };
  const clock = createClock($("#clock"), {
    level,
    showMinuteNumbers: saved.minuteNumbers,
    // 動かしている間は、針と食いちがう古い時刻を見せない
    onGrab() { stopSpeaking(); view.prompt.classList.add("moving"); },
    onRelease(time) { show(time); speak(timeReading(time)); },
  });
  clock.setMovable({ hour: true, minute: true });
  clock.setTime(makeTime(3));
  show(makeTime(3));
  if (saved.voice) {
    const again = document.createElement("button");
    again.className = "big again";
    again.innerHTML = `${icon("speaker")}<span>もういちど きく</span>`;
    again.addEventListener("click", () => speak(timeReading(clock.getTime())));
    view.controls.replaceChildren(again);
  }
  speak("はりを うごかしてみよう");
}

function showResult(mode, stars) {
  save({ stars: saved.stars + stars });
  render("result");
  $("#result").dataset.mode = mode;
  $("#result-stars").innerHTML = icon("star").repeat(stars);
  playEffect("fanfare");
  setTimeout(() => {
    if (current === "result") speak(`よくできました！ ほしを ${starReading(stars)} あつめたよ`);
  }, saved.sound ? 1300 : 200);
}

// ---- おうちのひとへ ----

const TOGGLES = ["voice", "sound", "minuteNumbers"];

function renderParents() {
  $("#parents-body").scrollTop = 0;
  $(`input[name=level][value="${saved.level}"]`).checked = true;
  for (const key of TOGGLES) $(`#set-${key}`).checked = saved[key];
  $("#parents-stars").textContent = saved.stars;
  renderInstall();
}

function renderInstall() {
  const installed = isInstalled();
  $("#installed").hidden = !installed;
  $("#install-guide").hidden = installed;
  $("#install").hidden = !canInstall();
}

for (const input of document.querySelectorAll("input[name=level]")) {
  input.addEventListener("change", () => save({ level: Number(input.value) }));
}
for (const key of TOGGLES) {
  $(`#set-${key}`).addEventListener("change", (event) => save({ [key]: event.target.checked }));
}
$("#install").addEventListener("click", install);
$("#reset").addEventListener("click", () => $("#confirm").showModal());
$("#confirm-no").addEventListener("click", () => $("#confirm").close());
$("#confirm-yes").addEventListener("click", () => {
  save({ stars: 0 });
  $("#confirm").close();
  $("#parents-stars").textContent = saved.stars;
});

// ---- 起動 ----

document.addEventListener("click", unlockAudio, { capture: true });
for (const button of document.querySelectorAll("[data-open]")) {
  button.addEventListener("click", () => open(button.dataset.open));
}
for (const button of document.querySelectorAll(".go-home")) button.addEventListener("click", goHome);
$("#replay").addEventListener("click", () => quiz?.replay());
$("#once-more").addEventListener("click", () => {
  if (!leaving) render($("#result").dataset.mode);
});

// 誤操作を防ぐ（CSSの touch-action だけでは止まらない端末のため）
for (const type of ["contextmenu", "gesturestart", "dblclick", "dragstart"]) {
  document.addEventListener(type, (event) => event.preventDefault());
}
document.addEventListener("touchmove", (event) => {
  if (event.touches.length > 1 && event.cancelable) event.preventDefault();
}, { passive: false });
document.addEventListener("visibilitychange", () => { if (document.hidden) stopSpeaking(); });

$("#version").textContent = `v${self.APP_VERSION}`;
history.replaceState({ screen: "home" }, "");
render("home");

watchInstall(renderInstall);
watchUpdates((apply) => {
  const button = $("#update"); // ホーム画面の中にあるので、あそびの途中には見えない
  button.hidden = false;
  button.onclick = () => {
    button.disabled = true;
    apply();
  };
});
