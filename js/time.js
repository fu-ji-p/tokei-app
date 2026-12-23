// 時刻の計算・読み・出題。DOMに依存しない純粋な関数だけを置く。
// 時刻は「12時からの通算分」(0〜719) で表す。例: 3じはん = 210、12じ = 0

export const FULL_DAY = 720;
/** クイズ1ラウンドの、各問題の細かさ（分）。だんだん細かくなる */
export const ROUND_STEPS = [60, 30, 5, 5, 1];

const HOUR_READING = {
  1: "いちじ", 2: "にじ", 3: "さんじ", 4: "よじ", 5: "ごじ", 6: "ろくじ",
  7: "しちじ", 8: "はちじ", 9: "くじ", 10: "じゅうじ", 11: "じゅういちじ", 12: "じゅうにじ",
};
const TENS_READING = ["", "じゅう", "にじゅう", "さんじゅう", "よんじゅう", "ごじゅう"];
/** 分の1の位 → [ふん／ぷん, 読み]。0は「10ぷん」などのとき */
const ONES = [
  ["ぷん", "じゅっぷん"], ["ぷん", "いっぷん"], ["ふん", "にふん"], ["ぷん", "さんぷん"], ["ぷん", "よんぷん"],
  ["ふん", "ごふん"], ["ぷん", "ろっぷん"], ["ふん", "ななふん"], ["ぷん", "はっぷん"], ["ふん", "きゅうふん"],
];
/** 分 → [画面表示, 読み] */
const MINUTE = Array.from({ length: 60 }, (_, minute) => {
  if (minute === 0) return ["", ""];
  if (minute === 30) return ["はん", "はん"];
  const ten = Math.floor(minute / 10);
  const [suffix, reading] = ONES[minute % 10];
  // 20ぷんは「に＋じゅっぷん」、21ぷんは「にじゅう＋いっぷん」
  const head = minute % 10 === 0 ? TENS_READING[ten].replace("じゅう", "") : TENS_READING[ten];
  return [`${minute}${suffix}`, head + reading];
});
const STAR_READING = { 1: "ひとつ", 2: "ふたつ", 3: "みっつ", 4: "よっつ", 5: "いつつ" };

const mod = (n, size) => ((n % size) + size) % size;

export const makeTime = (hour, minute = 0) => (hour % 12) * 60 + minute;
export const hourOf = (time) => Math.floor(mod(time, FULL_DAY) / 60) || 12;
export const minuteOf = (time) => mod(time, 60);

// ---- 角度（12時の位置が0度、時計回り） ----

export const minuteAngle = (time) => minuteOf(time) * 6;
export const hourAngle = (time) => (hourOf(time) % 12) * 30 + minuteOf(time) * 0.5;

/** 中心からのずれ (右が+x、下が+y) を角度にする */
export const pointToAngle = (dx, dy) => mod(Math.atan2(dx, -dy) * 180 / Math.PI, 360);

/** from から to へ、最短方向に回すときの差 (-180以上180未満) */
export const shortestTurn = (from, to) => mod(to - from + 180, 360) - 180;

/** 長い針を angle まで回した時刻（丸める前）。12をまたぐと時も進む／戻る */
export const turnMinuteHand = (time, angle) =>
  mod(time + shortestTurn(minuteAngle(time), angle) / 6, FULL_DAY);

/** 短い針を angle に近い「時」へ動かした時刻。分は変えない */
export const turnHourHand = (time, angle) => {
  const minute = minuteOf(time);
  return mod(Math.round((angle - minute * 0.5) / 30), 12) * 60 + minute;
};

export const snapTime = (time, step) => mod(Math.round(time / step) * step, FULL_DAY);
export const addMinutes = (time, minutes) => mod(time + minutes, FULL_DAY);

// ---- 表記と読み ----

/** 表示の部品。note は「はん」に添える「30ぷん」 */
export const timeParts = (time) => ({
  hour: `${hourOf(time)}じ`,
  minute: MINUTE[minuteOf(time)][0],
  note: minuteOf(time) === 30 ? "30ぷん" : "",
});

export const timeText = (time) => {
  const { hour, minute } = timeParts(time);
  return minute ? `${hour} ${minute}` : hour;
};

export const timeReading = (time) => {
  const minute = MINUTE[minuteOf(time)][1];
  return HOUR_READING[hourOf(time)] + (minute && ` ${minute}`);
};

export const starReading = (count) => STAR_READING[count];

// ---- 出題 ----

const timesBy = (step) => Array.from({ length: FULL_DAY / step }, (_, i) => i * step);

/** その細かさの問題に出す時刻。30なら「はん」だけ、5なら 0・30分以外、1なら5分きざみ以外 */
export const questionTimes = (step) => {
  const coarser = { 30: 60, 5: 30, 1: 5 }[step];
  return timesBy(step).filter((time) => !coarser || time % coarser !== 0);
};

const pick = (list, random) => list[Math.floor(random() * list.length)];

/** 直前の時刻 previous と違う時刻を選ぶ */
export const nextQuestion = (step, previous = null, random = Math.random) =>
  pick(questionTimes(step).filter((time) => time !== previous), random);

/** 正解1つと誤答2つ。「○じ」以外では、誤答の1つを「時が1つずれた時刻」にする */
export const makeChoices = (answer, step, random = Math.random) => {
  const choices = [answer];
  if (step < 60) choices.push(addMinutes(answer, random() < 0.5 ? 60 : -60));
  while (choices.length < 3) {
    choices.push(pick(timesBy(step).filter((time) => !choices.includes(time)), random));
  }
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  return choices;
};

/** 針を合わせられたか。1分単位の問題は指では合わせにくいので、前後1分まで正解にする */
export const isMatch = (time, answer, step) => {
  const gap = mod(time - answer, FULL_DAY);
  return Math.min(gap, FULL_DAY - gap) <= (step === 1 ? 1 : 0);
};

/** 1回目で正解した数。最低でも1つはあげる */
export const starsFor = (firstTryCount) => Math.max(1, firstTryCount);
