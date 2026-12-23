import test from "node:test";
import assert from "node:assert/strict";
import {
  STEP, addMinutes, allTimes, hourAngle, hourOf, makeChoices, makeTime, minuteAngle, minuteOf,
  nextQuestion, pointToAngle, shortestTurn, snapTime, starsFor, timeParts, timeReading, timeText,
  turnHourHand, turnMinuteHand,
} from "../js/time.js";

const LEVELS = [1, 2, 3];

/** 結果を固定できる乱数 */
function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

test("針の角度", () => {
  for (const [h, m, hour, minute] of [[3, 0, 90, 0], [3, 30, 105, 180], [12, 0, 0, 0], [9, 45, 292.5, 270]]) {
    assert.equal(hourAngle(makeTime(h, m)), hour, `${h}:${m} 時針`);
    assert.equal(minuteAngle(makeTime(h, m)), minute, `${h}:${m} 分針`);
  }
});

test("指の位置から角度", () => {
  for (const [dx, dy, angle] of [[0, -1, 0], [1, 0, 90], [0, 1, 180], [-1, 0, 270]]) {
    assert.ok(Math.abs(pointToAngle(dx, dy) - angle) < 1e-9);
  }
});

test("レベルの単位に丸める", () => {
  const at = (angle, level) => snapTime(turnMinuteHand(makeTime(3), angle), level);
  assert.equal(at(17, 3), makeTime(3, 5));
  assert.equal(at(44, 3), makeTime(3, 5));
  assert.equal(at(46, 3), makeTime(3, 10));
  assert.equal(at(170, 2), makeTime(3, 30));
  assert.equal(at(80, 2), makeTime(3, 0));
  assert.equal(at(170, 1), makeTime(3, 0));
  assert.equal(snapTime(makeTime(3, 40), 1), makeTime(4));
  assert.equal(snapTime(719, 3), makeTime(12), "11じ59ふんは12じへ");
  for (const level of LEVELS) {
    for (let t = 0; t < 720; t += 0.7) assert.equal(snapTime(t, level) % STEP[level], 0);
  }
});

test("長い針が12をまたぐと時が進む・戻る", () => {
  const forward = [180, 0].reduce((list, angle) => [...list, snapTime(turnMinuteHand(list.at(-1), angle - 1), 2)], [makeTime(12)]);
  assert.deepEqual(forward.map(timeText), ["12じ", "12じ はん", "1じ"]);
  const back = [180, 0].reduce((list, angle) => [...list, snapTime(turnMinuteHand(list.at(-1), angle + 1), 2)], [makeTime(1)]);
  assert.deepEqual(back.map(timeText), ["1じ", "12じ はん", "12じ"]);
  assert.equal(snapTime(turnMinuteHand(makeTime(11, 55), 0), 3), makeTime(12));
  assert.equal(snapTime(turnMinuteHand(makeTime(12), 330), 3), makeTime(11, 55));
});

test("細かく1周回すと、ちょうど1時間動く", () => {
  let time = makeTime(12);
  for (let a = 3; a <= 360; a += 3) time = turnMinuteHand(time, a % 360);
  assert.ok(Math.abs(time - 60) < 1e-6);
  for (let a = 357; a >= 0; a -= 3) time = turnMinuteHand(time, a);
  assert.equal(snapTime(time, 3), makeTime(12));
});

test("短い針は分を保ったまま時だけ変える", () => {
  assert.equal(turnHourHand(makeTime(3, 30), 200), makeTime(6, 30));
  assert.equal(turnHourHand(makeTime(3), 350), makeTime(12));
  assert.equal(turnHourHand(makeTime(3, 55), 2), makeTime(11, 55));
  for (const time of allTimes(3)) assert.equal(turnHourHand(time, hourAngle(time)), time);
});

test("最短方向に回す", () => {
  assert.equal(shortestTurn(330, 0), 30);
  assert.equal(shortestTurn(0, 330), -30);
});

test("時の読み", () => {
  const expected = ["いちじ", "にじ", "さんじ", "よじ", "ごじ", "ろくじ", "しちじ", "はちじ", "くじ", "じゅうじ", "じゅういちじ", "じゅうにじ"];
  expected.forEach((reading, i) => assert.equal(timeReading(makeTime(i + 1)), reading));
});

test("分の表示と読み", () => {
  const expected = [
    [5, "5ふん", "ごふん"], [10, "10ぷん", "じゅっぷん"], [15, "15ふん", "じゅうごふん"],
    [20, "20ぷん", "にじゅっぷん"], [25, "25ふん", "にじゅうごふん"], [30, "はん", "はん"],
    [35, "35ふん", "さんじゅうごふん"], [40, "40ぷん", "よんじゅっぷん"], [45, "45ふん", "よんじゅうごふん"],
    [50, "50ぷん", "ごじゅっぷん"], [55, "55ふん", "ごじゅうごふん"],
  ];
  for (const [m, text, reading] of expected) {
    assert.equal(timeText(makeTime(3, m)), `3じ ${text}`);
    assert.equal(timeReading(makeTime(4, m)), `よじ ${reading}`);
  }
  assert.equal(timeText(makeTime(3)), "3じ");
  assert.equal(timeText(makeTime(12)), "12じ");
});

test("30ぷんの併記はレベル3だけ", () => {
  assert.deepEqual(LEVELS.map((level) => timeParts(makeTime(3, 30), level).note), ["", "", "30ぷん"]);
  assert.equal(timeParts(makeTime(3, 25), 3).note, "");
});

test("出題は範囲内で、同じ時刻が続かない", () => {
  for (const level of LEVELS) {
    const random = seeded(level);
    const seen = new Set();
    let previous = null;
    for (let i = 0; i < 5000; i++) {
      const time = nextQuestion(level, previous, random);
      assert.ok(hourOf(time) >= 1 && hourOf(time) <= 12);
      assert.equal(minuteOf(time) % STEP[level], 0);
      assert.notEqual(time, previous);
      seen.add(time);
      previous = time;
    }
    assert.equal(seen.size, 720 / STEP[level], "すべての時刻が出る");
  }
});

test("選択肢は3つとも異なり、正解を1つだけ含む", () => {
  for (const level of LEVELS) {
    const random = seeded(level + 10);
    const positions = new Set();
    for (const answer of allTimes(level)) {
      for (let i = 0; i < 20; i++) {
        const choices = makeChoices(answer, level, random);
        assert.equal(new Set(choices).size, 3);
        assert.equal(choices.filter((c) => c === answer).length, 1);
        for (const c of choices) assert.ok(allTimes(level).includes(c));
        if (level > 1) {
          assert.ok(choices.includes(addMinutes(answer, 60)) || choices.includes(addMinutes(answer, -60)));
        }
        positions.add(choices.indexOf(answer));
      }
    }
    assert.equal(positions.size, 3, "正解の位置が偏らない");
  }
});

test("星は最低1つ", () => {
  assert.deepEqual([0, 1, 5].map(starsFor), [1, 1, 5]);
});
