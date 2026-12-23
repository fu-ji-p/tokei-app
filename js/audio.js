// 読み上げ (Web Speech API) と効果音 (Web Audio API)。使えない環境では黙って何もしない
import { saved } from "./storage.js";

const synth = window.speechSynthesis;
let context = null;
let speaking = null; // 再生中の読み上げ { finish }
let speechUnlocked = false;

/** ボタンが押されたときに呼ぶ。iPhoneは最初のタップまで音を出せないため */
export function unlockAudio() {
  try {
    context ??= new (window.AudioContext ?? window.webkitAudioContext)();
    if (context.state !== "running") context.resume().catch(() => {});
  } catch { /* 効果音なしで続ける */ }
  if (!speechUnlocked && canSpeak()) {
    speechUnlocked = true;
    const empty = new SpeechSynthesisUtterance("");
    empty.volume = 0;
    synth.speak(empty);
  }
}

const japaneseVoice = () => synth.getVoices().find((voice) => /^ja\b|^ja_/i.test(voice.lang));

function canSpeak() {
  if (!synth || typeof SpeechSynthesisUtterance === "undefined") return false;
  // 一覧が空の端末もあるので、「一覧はあるのに日本語がない」ときだけ使えないとみなす
  return synth.getVoices().length === 0 || Boolean(japaneseVoice());
}
synth?.getVoices(); // 一覧の読み込みを始めさせる

export function stopSpeaking() {
  if (!speaking) return false;
  speaking.finish();
  synth.cancel();
  return true;
}

/** ひらがなの読みを渡す。読み終わるか、止められるか、鳴らせないとわかったら完了する */
export function speak(text) {
  const interrupted = stopSpeaking();
  if (!saved.voice || !canSpeak()) return Promise.resolve();
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    const timers = [];
    const job = {
      utterance, // 参照を残さないと、読み終わりの通知が来ない端末がある
      finish() {
        timers.forEach(clearTimeout);
        if (speaking === job) speaking = null;
        resolve();
      },
    };
    speaking = job;
    utterance.lang = "ja-JP";
    utterance.rate = 0.9;
    const voice = japaneseVoice();
    if (voice) utterance.voice = voice;
    utterance.onend = utterance.onerror = job.finish;
    // 通知が来ない端末でも、あそびが止まらないようにする
    const noStart = setTimeout(job.finish, 2500);
    utterance.onstart = () => clearTimeout(noStart);
    timers.push(noStart, setTimeout(job.finish, 3000 + text.length * 350));
    // cancel() の直後に speak() すると無視される端末があるので、少し間をあける
    if (interrupted) timers.push(setTimeout(() => synth.speak(utterance), 80));
    else synth.speak(utterance);
  });
}

function tone(frequency, start, length, { type = "sine", volume = 0.2 } = {}) {
  const at = context.currentTime + start;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(at);
  oscillator.stop(at + length);
}

const EFFECTS = {
  correct() {
    tone(659, 0, 0.25, { type: "triangle" });
    tone(988, 0.16, 0.45, { type: "triangle" });
  },
  wrong() {
    tone(262, 0, 0.45, { volume: 0.16 });
  },
  fanfare() {
    [523, 523, 523, 659, 784].forEach((f, i) => tone(f, [0, 0.14, 0.28, 0.42, 0.62][i], i === 4 ? 0.8 : 0.2, { type: "triangle" }));
  },
};

export function playEffect(name) {
  if (saved.sound && context?.state === "running") EFFECTS[name]();
}
