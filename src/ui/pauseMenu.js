import { QUALITY_MODES, loadMode } from '../core/quality.js';
import { SIGNALS, sendSignal } from '../input/signals.js';
import { createElement } from './dom.js';
import { VOLUME_CHANNELS } from './settings.js';

const capitalised = (word) => word[0].toUpperCase() + word.slice(1);

const option = (group, value) =>
  `<button class="option" type="button" data-${group}="${value}">${capitalised(value)}</button>`;

const slider = (channel) => `
  <label class="slider">
    <span>${capitalised(channel)}</span>
    <input type="range" min="0" max="100" step="5" data-channel="${channel}">
  </label>`;

const MARKUP = `
  <section class="screen pause-screen" hidden role="dialog" aria-labelledby="pause-headline">
    <div class="screen-body">
      <h2 id="pause-headline">Paused</h2>
      <div class="actions">
        <button class="button primary resume" type="button">Resume</button>
        <button class="button restart" type="button">Restart</button>
      </div>
      <fieldset class="options">
        <legend class="label">Quality</legend>
        ${QUALITY_MODES.map((mode) => option('quality', mode)).join('')}
      </fieldset>
      <fieldset class="options touch-only">
        <legend class="label">Steering</legend>
        ${['drag', 'tilt'].map((mode) => option('steering', mode)).join('')}
      </fieldset>
      <fieldset class="volume">
        <legend class="label">Sound</legend>
        ${VOLUME_CHANNELS.map(slider).join('')}
        <button class="option mute" type="button">Mute</button>
      </fieldset>
    </div>
  </section>`;

export function createPauseMenu({ events, settings, onSettings, onResume, onRestart }) {
  const element = createElement(MARKUP);
  const resume = element.querySelector('.resume');
  const mute = element.querySelector('.mute');

  const select = (group, value) => {
    for (const button of element.querySelectorAll(`[data-${group}]`)) {
      button.setAttribute('aria-pressed', button.dataset[group] === value);
    }
  };
  const showMuted = () => mute.setAttribute('aria-pressed', settings.muted);

  resume.addEventListener('click', onResume);
  element.querySelector('.restart').addEventListener('click', onRestart);
  mute.addEventListener('click', () => onSettings({ muted: !settings.muted }));

  for (const button of element.querySelectorAll('[data-quality]')) {
    button.addEventListener('click', () => {
      events.emit('qualityMode', { mode: button.dataset.quality });
      select('quality', button.dataset.quality);
    });
  }
  for (const button of element.querySelectorAll('[data-steering]')) {
    button.addEventListener('click', () => sendSignal(SIGNALS.steeringRequest, button.dataset.steering));
  }
  for (const input of element.querySelectorAll('input')) {
    input.value = settings[input.dataset.channel] * 100;
    input.addEventListener('input', () => onSettings({ [input.dataset.channel]: input.value / 100 }));
  }
  window.addEventListener(SIGNALS.steeringChange, ({ detail }) => select('steering', detail));

  select('quality', loadMode());
  select('steering', 'drag');
  showMuted();

  return {
    element,
    showMuted,
    show() {
      element.hidden = false;
      resume.focus({ preventScroll: true });
    },
    hide() {
      element.hidden = true;
    },
  };
}
