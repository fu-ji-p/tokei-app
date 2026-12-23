// 「なんじかな？」(read) と「あわせてみよう」(match) の進行
import { playEffect, speak } from "./audio.js";
import {
  ROUND_LENGTH, makeChoices, makeTime, nextQuestion, starsFor, timeParts, timeReading, timeText,
} from "./time.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const RETRY_TEXT = "もういちど かんがえてみよう";

let previous = null; // ラウンドをまたいでも同じ時刻を続けない

/** 「3じ」「はん」「30ぷん」を並べたHTML。文字はすべて time.js の表から来る */
export function timeHtml(time, level) {
  const { hour, minute, note } = timeParts(time, level);
  return `<span class="time"><span>${hour}</span>${minute && ` <span>${minute}</span>`}`
    + `${note && ` <small>${note}</small>`}</span>`;
}

/**
 * @param {{mode: "read"|"match", level: number, clock: object, view: object, onFinish: (stars: number) => void}} options
 * view: prompt・controls・dots・stage の各要素
 */
export function startQuiz({ mode, level, clock, view, onFinish }) {
  let stopped = false;
  let busy = false;
  let index = 0;
  let mistakes = 0;
  let firstTry = 0;
  let answer = null;
  let message = 0;

  const isRead = mode === "read";

  function showPrompt() {
    message++;
    view.prompt.className = "prompt";
    view.prompt.innerHTML = isRead ? "なんじかな？"
      : `${timeHtml(answer, level)} <span class="ask">に あわせてね</span>`;
  }

  /** ひとこと出して読み上げる。読み終わっても、文字だけで読める時間は残す */
  async function say(text, reading, kind) {
    const id = ++message;
    view.prompt.className = `prompt ${kind}`;
    view.prompt.textContent = text;
    await Promise.all([speak(reading), wait(1800)]);
    return id === message;
  }

  const readQuestion = () => speak(isRead ? "なんじかな？" : `${timeReading(answer)}に あわせてね`);

  function ask() {
    busy = false;
    mistakes = 0;
    answer = nextQuestion(level, previous);
    previous = answer;
    view.setProgress(index);
    view.stage.classList.remove("celebrate");
    clock.showGhost(null);
    if (isRead) {
      clock.setTime(answer);
      showChoices();
    } else {
      if (clock.getTime() === answer) clock.setTime(makeTime(answer === makeTime(3) ? 9 : 3));
      clock.setMovable({ hour: true, minute: level > 1 });
    }
    showPrompt();
    readQuestion();
  }

  function showChoices() {
    view.controls.replaceChildren(...makeChoices(answer, level).map((time) => {
      const button = document.createElement("button");
      button.className = "big choice";
      button.dataset.time = time;
      button.innerHTML = timeHtml(time, level);
      button.addEventListener("click", () => choose(button, time));
      return button;
    }));
  }

  async function choose(button, time) {
    if (busy || button.classList.contains("faded")) return;
    busy = true;
    button.classList.add("chosen");
    await speak(timeReading(time));
    if (stopped) return;
    button.classList.remove("chosen");
    if (time === answer) {
      button.classList.remove("hint");
      button.classList.add("right");
      return correct();
    }
    button.classList.add("faded");
    button.setAttribute("aria-disabled", "true");
    return wrong(() => view.controls.querySelector(`[data-time="${answer}"]`).classList.add("hint"));
  }

  function check() {
    if (busy || clock.isDragging()) return;
    busy = true;
    if (clock.getTime() === answer) {
      clock.setMovable({ hour: false, minute: false });
      return correct();
    }
    view.stage.classList.remove("shake");
    void view.stage.offsetWidth; // 揺れを最初からやり直す
    view.stage.classList.add("shake");
    return wrong(() => clock.showGhost(answer));
  }

  async function correct() {
    if (mistakes === 0) firstTry++;
    index++;
    view.setProgress(index);
    view.stage.classList.add("celebrate");
    playEffect("correct");
    await wait(500);
    if (stopped) return;
    await say(`せいかい！ ${timeText(answer)} だね`, `せいかい！ ${timeReading(answer)} だね`, "good");
    if (stopped) return;
    if (index < ROUND_LENGTH) return ask();
    view.stage.classList.remove("celebrate");
    onFinish(starsFor(firstTry));
  }

  async function wrong(showHint) {
    mistakes++;
    playEffect("wrong");
    if (mistakes >= 2) showHint();
    // すぐに次を試せるようにする。ただし連打を2回のまちがいに数えない
    setTimeout(() => { busy = false; }, isRead ? 0 : 800);
    if (await say(RETRY_TEXT, RETRY_TEXT, "retry") && !stopped) showPrompt();
  }

  if (!isRead) {
    const button = document.createElement("button");
    button.className = "big done";
    button.textContent = "できた！";
    button.addEventListener("click", check);
    view.controls.replaceChildren(button);
    clock.setTime(makeTime(3));
  }
  ask();

  return {
    stop() { stopped = true; },
    replay() { if (!busy) readQuestion(); },
  };
}
