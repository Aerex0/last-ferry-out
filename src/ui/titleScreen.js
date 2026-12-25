import { createElement } from './dom.js';
import { fillFields, recordFields } from './records.js';

const CONTROLS = [
  [['W', 'A', 'S', 'D'], 'Drive and swerve, arrows work too'],
  [['Shift'], 'Boost'],
  [['Space'], 'Handbrake drift'],
  [['C'], 'Look back'],
  [['Esc', 'P'], 'Pause'],
  [['M'], 'Mute'],
];

const controlRow = ([keys, action]) =>
  `<div><dt>${keys.map((key) => `<kbd>${key}</kbd>`).join('')}</dt><dd>${action}</dd></div>`;

const MARKUP = `
  <section class="screen title-screen" hidden>
    <div class="screen-body">
      <p class="label">The city is coming down</p>
      <h1 class="game-name">Last<br>Ferry <em>Out</em></h1>
      <dl class="controls keyboard-only">${CONTROLS.map(controlRow).join('')}</dl>
      <p class="touch-only touch-help">Slide your thumb to steer. Throttle is automatic. Hold BOOST or DRIFT.</p>
      <button class="button primary" type="button">Start run</button>
      <p class="hint keyboard-only">Click, Enter or Space to start</p>
      <dl class="records">
        <div><dt>Best escape</dt><dd data-field="bestTime"></dd></div>
        <div><dt>Best distance</dt><dd data-field="bestDistance"></dd></div>
      </dl>
    </div>
  </section>`;

export function createTitleScreen({ run, onStart }) {
  const element = createElement(MARKUP);
  element.addEventListener('click', onStart);

  return {
    element,
    show() {
      element.hidden = false;
      element.querySelector('.records').hidden = !run.bestTime && !run.bestDistance;
      fillFields(element, recordFields(run));
      element.querySelector('button').focus({ preventScroll: true });
    },
    hide() {
      element.hidden = true;
    },
  };
}
