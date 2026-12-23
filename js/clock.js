// SVG時計の描画と、針のドラッグ・キーボード操作
import {
  STEP, addMinutes, hourAngle, hourOf, minuteAngle, minuteOf, pointToAngle, shortestTurn, snapTime,
  turnHourHand, turnMinuteHand,
} from "./time.js";

const HOUR_COLOR = "#E5484D";
const MINUTE_COLOR = "#3E63DD";
const C = 100;

const polar = (radius, angle) => {
  const rad = angle * Math.PI / 180;
  return [C + radius * Math.sin(rad), C - radius * Math.cos(rad)].map((n) => n.toFixed(2));
};

function face(R, showMinuteNumbers) {
  const parts = [`<circle cx="100" cy="100" r="${R - 2}" fill="#fff" stroke="#5B4636" stroke-width="4"/>`];
  for (let i = 0; i < 60; i++) {
    const big = i % 5 === 0;
    const [x1, y1] = polar(R - 5, i * 6);
    const [x2, y2] = polar(R - (big ? 12 : 8.5), i * 6);
    parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#5B4636" stroke-width="${big ? 2.2 : 0.9}" stroke-linecap="round"/>`);
  }
  for (let n = 1; n <= 12; n++) {
    const [x, y] = polar(R * 0.74, n * 30);
    parts.push(`<text x="${x}" y="${y}" dy="0.36em" font-size="${(R * 0.2).toFixed(1)}" class="hour-number">${n}</text>`);
  }
  if (showMinuteNumbers) {
    for (let n = 0; n < 60; n += 5) {
      const [x, y] = polar(R + 8, n * 6);
      parts.push(`<text x="${x}" y="${y}" dy="0.36em" font-size="10" class="minute-number" fill="${MINUTE_COLOR}">${n}</text>`);
    }
  }
  return parts.join("");
}

const line = (length, width, color, extra = "") =>
  `<line x1="100" y1="100" x2="100" y2="${C - length}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" ${extra}/>`;

const hand = (name, label, length, width, color) =>
  `<g class="hand ${name}" role="slider" aria-label="${label}" aria-valuemin="0">
    ${line(length, width + 5, "#FFD43B", 'class="glow"')}
    ${line(length, width, color, 'class="needle"')}
    ${line(length, 28, "transparent", 'class="hit"')}
  </g>`;

/**
 * @param {HTMLElement} container
 * @param {{level: number, showMinuteNumbers: boolean, onGrab?: () => void, onRelease?: (time: number) => void}} options
 */
export function createClock(container, { level, showMinuteNumbers, onGrab, onRelease }) {
  const R = showMinuteNumbers ? 84 : 98;
  const hourLength = R * 0.5;
  const minuteLength = R * 0.8;
  container.innerHTML = `<svg viewBox="0 0 200 200" class="clock">
    ${face(R, showMinuteNumbers)}
    <g class="ghosts" hidden>
      <g class="ghost">${line(hourLength, 6, HOUR_COLOR)}</g>
      <g class="ghost">${line(minuteLength, 4, MINUTE_COLOR)}</g>
    </g>
    ${hand("hour", "みじかい はり", hourLength, 6, HOUR_COLOR)}
    ${hand("minute", "ながい はり", minuteLength, 4, MINUTE_COLOR)}
    <circle cx="100" cy="100" r="5.5" fill="#5B4636" class="pin"/>
  </svg>`;
  const svg = container.firstElementChild;
  const ghosts = svg.querySelector(".ghosts");
  const hourHand = svg.querySelector(".hour");
  const minuteHand = svg.querySelector(".minute");

  let time = 0; // ドラッグ中は丸める前の値になることがある
  let drag = null;
  const shown = { time: 0, hour: 0, minute: 0 }; // 逆回転を防ぐため、角度は360度を超えて積み上げる

  function draw(target) {
    // ちょうど半周のときは「最短」が決まらないので、時刻が進むなら時計回りにする
    const forward = shortestTurn(shown.time / 2, target / 2) > 0;
    const turn = (from, to) => {
      const degrees = shortestTurn(from, to);
      return degrees === -180 && forward ? 180 : degrees;
    };
    shown.time = target;
    shown.hour += turn(shown.hour, hourAngle(target));
    shown.minute += turn(shown.minute, minuteAngle(target));
    hourHand.style.transform = `rotate(${shown.hour}deg)`;
    minuteHand.style.transform = `rotate(${shown.minute}deg)`;
    const rounded = snapTime(target, 3);
    hourHand.setAttribute("aria-valuemax", 12);
    hourHand.setAttribute("aria-valuenow", hourOf(rounded));
    minuteHand.setAttribute("aria-valuemax", 59);
    minuteHand.setAttribute("aria-valuenow", minuteOf(rounded));
  }

  function setTime(next) {
    time = next;
    draw(time);
  }

  function pointerAngle(event) {
    const box = svg.getBoundingClientRect();
    const dx = event.clientX - (box.left + box.width / 2);
    const dy = event.clientY - (box.top + box.height / 2);
    // 中心のすぐそばは角度が安定しないので無視する
    return Math.hypot(dx, dy) < box.width * 0.05 ? null : pointToAngle(dx, dy);
  }

  function startDrag(event, target) {
    if (drag || !target.classList.contains("movable")) return;
    drag = { id: event.pointerId, target };
    svg.setPointerCapture(event.pointerId);
    target.classList.add("dragging");
    // レベル1の長い針は、1周まわす途中も指についてくるようにする（離すと12に戻る）
    svg.classList.toggle("following", target === minuteHand && level === 1);
    onGrab?.();
  }

  function moveDrag(event) {
    if (event.pointerId !== drag?.id) return;
    // すばやく回したときも、途中の位置をたどって回る向きをまちがえないようにする
    const path = event.getCoalescedEvents?.() ?? [];
    for (const point of path.length ? path : [event]) follow(point);
  }

  function follow(event) {
    const angle = pointerAngle(event);
    if (angle === null) return;
    if (drag.target === hourHand) {
      setTime(turnHourHand(time, angle));
    } else {
      time = turnMinuteHand(time, angle);
      draw(level === 1 ? time : snapTime(time, level));
    }
  }

  function endDrag(event) {
    if (event.pointerId !== drag?.id) return;
    drag.target.classList.remove("dragging");
    svg.classList.remove("following");
    drag = null;
    setTime(snapTime(time, level));
    onRelease?.(time);
  }

  for (const target of [hourHand, minuteHand]) {
    target.addEventListener("pointerdown", (event) => startDrag(event, target));
    target.addEventListener("keydown", (event) => {
      const direction = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
      if (!direction || drag || !target.classList.contains("movable")) return;
      event.preventDefault();
      setTime(addMinutes(time, direction * (target === hourHand ? 60 : STEP[level])));
      onRelease?.(time);
    });
  }
  svg.addEventListener("pointermove", moveDrag);
  svg.addEventListener("pointerup", endDrag);
  svg.addEventListener("pointercancel", endDrag);
  svg.addEventListener("lostpointercapture", endDrag);

  return {
    setTime,
    getTime: () => snapTime(time, level),
    isDragging: () => drag !== null,
    setMovable({ hour, minute }) {
      for (const [target, movable] of [[hourHand, hour], [minuteHand, minute]]) {
        target.classList.toggle("movable", movable);
        if (movable) target.setAttribute("tabindex", "0");
        else target.removeAttribute("tabindex");
      }
    },
    /** 正しい針の位置を薄い影で見せる。null で消す */
    showGhost(target) {
      ghosts.toggleAttribute("hidden", target === null);
      if (target === null) return;
      ghosts.children[0].style.transform = `rotate(${hourAngle(target)}deg)`;
      ghosts.children[1].style.transform = `rotate(${minuteAngle(target)}deg)`;
    },
  };
}
