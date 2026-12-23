import { createElement } from './dom.js';
import { formatClock, formatDistance } from './format.js';

const ARM_DELAY = 700;

const HEADLINES = {
  escaped: 'Escaped',
  caught: 'Caught by the collapse',
  wrecked: 'Wrecked',
  timeout: 'Out of time',
};

const CONTROLS = [
  [['W', 'A', 'S', 'D'], 'Drive and swerve, arrows work too'],
  [['Space', 'Shift'], 'Boost'],
  [['X', 'J'], 'Drift'],
  [['C'], 'Look back'],
  [['M'], 'Mute'],
];

const controlRow = ([keys, action]) =>
  `<div><dt>${keys.map((key) => `<kbd>${key}</kbd>`).join('')}</dt><dd>${action}</dd></div>`;

const TITLE_MARKUP = `
  <section class="screen title-screen" hidden>
    <div class="screen-body">
      <p class="label">The city is coming down</p>
      <h1>Collapse<br><em>Run</em></h1>
      <dl class="controls keyboard-only">${CONTROLS.map(controlRow).join('')}</dl>
      <p class="touch-only touch-help">Drag to steer. Throttle is automatic. Hold BOOST or DRIFT.</p>
      <button class="button primary" type="button">Start run</button>
      <p class="hint keyboard-only">Click, Enter or Space to start</p>
      <dl class="records">
        <div><dt>Best escape</dt><dd data-field="bestTime"></dd></div>
        <div><dt>Best distance</dt><dd data-field="bestDistance"></dd></div>
      </dl>
    </div>
  </section>`;

const RESULTS_MARKUP = `
  <section class="screen results-screen" hidden role="dialog" aria-labelledby="results-headline">
    <div class="screen-body">
      <p class="record">New record</p>
      <h2 id="results-headline"></h2>
      <dl class="records">
        <div><dt>Distance</dt><dd data-field="distance"></dd></div>
        <div><dt>Time</dt><dd data-field="time"></dd></div>
        <div><dt>Best escape</dt><dd data-field="bestTime"></dd></div>
        <div><dt>Best distance</dt><dd data-field="bestDistance"></dd></div>
      </dl>
      <div class="actions">
        <button class="button primary retry" type="button">Retry</button>
        <button class="button keep" type="button">Keep driving</button>
      </div>
    </div>
  </section>`;

const fill = (screen, values) => {
  for (const [field, text] of Object.entries(values)) {
    const node = screen.querySelector(`[data-field="${field}"]`);
    if (node) node.textContent = text;
  }
};

const records = (run) => ({
  bestTime: formatClock(run.bestTime),
  bestDistance: `${formatDistance(run.bestDistance ?? 0)} m`,
});

export function createScreens(root, { events, run, onStart, onContinue }) {
  const title = createElement(TITLE_MARKUP);
  const results = createElement(RESULTS_MARKUP);
  const retry = results.querySelector('.retry');
  const keep = results.querySelector('.keep');
  root.append(title, results);

  let armed = false;
  let armTimer = 0;

  const showTitle = () => {
    fill(title, records(run));
    title.querySelector('button').focus({ preventScroll: true });
  };

  const showResults = () => {
    results.dataset.outcome = run.outcome;
    results.querySelector('h2').textContent = HEADLINES[run.outcome] ?? '';
    results.querySelector('.record').hidden = !run.isRecord;
    keep.hidden = run.outcome !== 'escaped';
    fill(results, { ...records(run), distance: `${formatDistance(run.distance)} m`, time: formatClock(run.time) });
  };

  const show = (phase) => {
    document.documentElement.dataset.phase = phase;
    document.activeElement?.blur?.();
    title.hidden = phase !== 'title';
    results.hidden = phase !== 'over';
    clearTimeout(armTimer);
    armed = phase === 'title';
    if (phase === 'title') showTitle();
    if (phase !== 'over') return;
    showResults();
    // Boost is Space: without a pause a held key would skip straight past the results.
    armTimer = setTimeout(() => {
      armed = true;
      (keep.hidden ? retry : keep).focus({ preventScroll: true });
    }, ARM_DELAY);
  };

  const act = (action) => {
    if (armed) action();
  };

  title.addEventListener('click', () => act(onStart));
  retry.addEventListener('click', () => act(onStart));
  keep.addEventListener('click', () => act(onContinue));

  window.addEventListener('keydown', (event) => {
    if (run.phase === 'running' || (event.code !== 'Enter' && event.code !== 'Space')) return;
    const onButton = event.target.closest?.('button');
    if (event.repeat || !armed) event.preventDefault();
    else if (!onButton) {
      event.preventDefault();
      onStart();
    }
  });

  events.on('phase', ({ phase }) => show(phase));
  show(run.phase);
}
