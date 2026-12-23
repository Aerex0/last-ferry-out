import { RULES } from '../config.js';
import { createElement, onChange, textBinding } from './dom.js';

const SHOW_GAP = RULES.wavePanicGap * 0.8;
const CRITICAL_GAP = RULES.wavePanicGap * 0.4;

const MARKUP = `
  <p class="wave-warning" hidden>
    <span>Collapse</span>
    <b></b>
    <small>m behind</small>
  </p>`;

export function createWaveWarning() {
  const element = createElement(MARKUP);
  const setHidden = onChange((hidden) => (element.hidden = hidden));
  const setGap = textBinding(element.querySelector('b'));
  const setCritical = onChange((critical) => element.classList.toggle('critical', critical));

  return {
    element,
    update({ wave }) {
      setHidden(wave.gap > SHOW_GAP);
      setGap(Math.max(0, Math.round(wave.gap)));
      setCritical(wave.gap < CRITICAL_GAP);
    },
  };
}
