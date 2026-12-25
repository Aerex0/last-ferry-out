import { RULES } from '../config.js';
import { createElement } from './dom.js';
import { formatClock, formatDistance } from './format.js';
import { fillFields, recordFields } from './records.js';

const ARM_DELAY = 600;

const HEADLINES = {
  escaped: 'Escaped',
  caught: 'Caught by the collapse',
  timeout: 'Out of time',
};

const MARKUP = `
  <section class="screen results-screen" hidden role="dialog" aria-labelledby="results-headline">
    <div class="screen-body">
      <p class="record">New record</p>
      <h2 id="results-headline"></h2>
      <dl class="records">
        <div><dt>Distance</dt><dd data-field="distance"></dd></div>
        <div><dt>Survived</dt><dd data-field="time"></dd></div>
        <div><dt>Checkpoints</dt><dd data-field="checkpoints"></dd></div>
        <div><dt>Best escape</dt><dd data-field="bestTime"></dd></div>
        <div class="best-distance"><dt>Best distance</dt><dd data-field="bestDistance"></dd></div>
      </dl>
      <div class="actions">
        <button class="button primary retry" type="button">Retry</button>
        <button class="button keep" type="button">Keep driving</button>
      </div>
      <p class="hint keyboard-only">R or Enter to go again</p>
    </div>
  </section>`;

/** Appears after the slow-motion beat when caught and once the car stands after an escape. Ignores input briefly so a held key cannot skip it. */
export function createResultsScreen({ run, events, onStart, onContinue }) {
  const element = createElement(MARKUP);
  const retry = element.querySelector('.retry');
  const keep = element.querySelector('.keep');
  let armed = false;
  let timer = 0;

  const restart = () => armed && onStart();
  retry.addEventListener('click', restart);
  keep.addEventListener('click', () => armed && onContinue());

  const reveal = () => {
    element.dataset.outcome = run.outcome;
    element.querySelector('h2').textContent = HEADLINES[run.outcome];
    element.querySelector('.record').hidden = !run.isRecord;
    keep.hidden = run.outcome !== 'escaped';
    fillFields(element, {
      ...recordFields(run),
      distance: `${formatDistance(run.distance)} m`,
      time: formatClock(run.time),
      checkpoints: String(run.checkpoints),
    });
    element.hidden = false;
    timer = setTimeout(() => {
      armed = true;
      retry.focus({ preventScroll: true });
    }, ARM_DELAY);
  };

  events.on('arrive', reveal);

  return {
    element,
    restart,
    show() {
      if (run.outcome === 'caught') timer = setTimeout(reveal, RULES.slowMotionSeconds * 1000);
      else if (run.outcome === 'timeout') reveal();
    },
    hide() {
      clearTimeout(timer);
      armed = false;
      element.hidden = true;
    },
  };
}
