// 設定と星の合計を端末に保存する。失敗しても例外を出さず、初期値で動かす
const KEY = "tokei-app:data";
const SCHEMA = 1;
const DEFAULTS = { level: 1, voice: true, sound: true, minuteNumbers: false, stars: 0 };

const VALID = {
  level: (v) => [1, 2, 3].includes(v),
  voice: (v) => typeof v === "boolean",
  sound: (v) => typeof v === "boolean",
  minuteNumbers: (v) => typeof v === "boolean",
  stars: (v) => Number.isSafeInteger(v) && v >= 0,
};

function load() {
  const data = { ...DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved?.schema === SCHEMA) {
      for (const key of Object.keys(DEFAULTS)) if (VALID[key](saved[key])) data[key] = saved[key];
    }
  } catch { /* 読めないときは初期値のまま */ }
  return data;
}

const data = load();

/** いまの設定と星の合計（読み取り用） */
export const saved = data;

export function save(changes) {
  Object.assign(data, changes);
  try {
    localStorage.setItem(KEY, JSON.stringify({ schema: SCHEMA, ...data }));
  } catch { /* 保存できない環境でも、開いている間は動かす */ }
}
