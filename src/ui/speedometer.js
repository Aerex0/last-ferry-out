import { createElement, onChange, textBinding } from './dom.js';
import { litTicks, toKmh } from './format.js';

const TICKS = 22;
const REDLINE_TICKS = 5;

const tick = (i) =>
  `<i class="${i >= TICKS - REDLINE_TICKS ? 'red' : ''}" style="--h: ${0.4 + 0.6 * (i / (TICKS - 1)) ** 1.7}"></i>`;

const MARKUP = `
  <section class="speedometer">
    <div class="ticks">${Array.from({ length: TICKS }, (_, i) => tick(i)).join('')}</div>
    <div class="readout">
      <div class="speed"><b></b><span class="label">km/h</span></div>
      <div class="gear" aria-label="Gear"><b></b></div>
    </div>
    <div class="boost-meter"><span class="label">Boost</span><div class="boost-track"><div class="boost-fill"></div></div></div>
  </section>`;

export function createSpeedometer() {
  const element = createElement(MARKUP);
  const ticks = [...element.querySelectorAll('.ticks i')];
  const boost = element.querySelector('.boost-meter');
  const boostFill = element.querySelector('.boost-fill');

  let lit = 0;
  const setTicks = (count) => {
    for (; lit < count; lit++) ticks[lit].classList.add('on');
    for (; lit > count; lit--) ticks[lit - 1].classList.remove('on');
  };
  const setSpeed = textBinding(element.querySelector('.speed b'));
  const setGear = textBinding(element.querySelector('.gear b'));
  const setBoost = onChange((percent) => (boostFill.style.transform = `scaleX(${percent / 100})`));
  const setBoosting = onChange((active) => boost.classList.toggle('active', active));

  return {
    element,
    update(view) {
      setTicks(litTicks(view.rpm, TICKS));
      setSpeed(toKmh(view.speed));
      setGear(view.gear);
      setBoost(Math.round(view.boost * 100));
      setBoosting(view.boosting);
    },
  };
}
