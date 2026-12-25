import { SIGNALS } from '../input/signals.js';
import { createElement } from './dom.js';
import { moveFocus } from './menuFocus.js';
import { createPauseMenu } from './pauseMenu.js';
import { createResultsScreen } from './resultsScreen.js';
import { loadSettings, saveSettings } from './settings.js';
import { createTitleScreen } from './titleScreen.js';

const PAUSE_KEYS = ['Escape', 'KeyP'];
const CONFIRM_KEYS = ['Enter', 'Space'];

const PAUSE_BUTTON = '<button class="pause-button" type="button" aria-label="Pause" tabindex="-1"></button>';

export function createScreens(root, { events, run, onStart, onContinue }) {
  const settings = loadSettings();
  const togglePause = () => events.emit('togglePause');

  const changeSettings = (changes) => {
    Object.assign(settings, changes);
    saveSettings(settings);
    events.emit('settings', { ...settings });
    pause.showMuted();
  };

  const title = createTitleScreen({ run, onStart });
  const results = createResultsScreen({ run, events, onStart, onContinue });
  const pause = createPauseMenu({
    events,
    settings,
    onSettings: changeSettings,
    onResume: togglePause,
    onRestart: onStart,
  });
  const pauseButton = createElement(PAUSE_BUTTON);
  pauseButton.addEventListener('click', togglePause);
  root.append(title.element, results.element, pause.element, pauseButton);

  const screens = { title, over: results, paused: pause };
  let shown = null;

  const show = (phase) => {
    document.documentElement.dataset.phase = phase;
    document.activeElement?.blur?.();
    shown?.hide();
    shown = screens[phase];
    shown?.show();
  };

  const confirm = () => {
    if (run.phase === 'title') onStart();
    else if (run.phase === 'over') results.restart();
  };

  const restart = () => {
    if (run.phase === 'paused') onStart();
    else if (run.phase === 'over') results.restart();
  };

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (moveFocus(root, event)) return;
    const onControl = event.target.closest?.('button, input');
    if (event.repeat) {
      if (onControl && CONFIRM_KEYS.includes(event.code)) event.preventDefault();
      return;
    }
    if (PAUSE_KEYS.includes(event.code)) togglePause();
    else if (event.code === 'KeyM') changeSettings({ muted: !settings.muted });
    else if (event.code === 'KeyR') restart();
    else if (CONFIRM_KEYS.includes(event.code) && !onControl && run.phase !== 'running') {
      event.preventDefault();
      confirm();
    }
  });
  window.addEventListener(SIGNALS.pause, togglePause);
  window.addEventListener(SIGNALS.confirm, () => (run.phase === 'paused' ? togglePause() : confirm()));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && run.phase === 'running') togglePause();
  });

  events.on('phase', ({ phase }) => show(phase));
  events.emit('settings', { ...settings });
  show(run.phase);
}
