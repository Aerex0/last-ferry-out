const ARROWS = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 };
const SLIDER_KEYS = ['ArrowLeft', 'ArrowRight'];

/** How far a key moves the focus: -1, 1 or 0. Left and right keep moving a slider. */
export function focusStep({ code, shiftKey, repeat }, isOnSlider) {
  if (code === 'Tab') return shiftKey ? -1 : 1;
  if (repeat || (isOnSlider && SLIDER_KEYS.includes(code))) return 0;
  return ARROWS[code] ?? 0;
}

/** The control after `from`, going round; without one (-1) the first or the last. */
export const nextIndex = (from, step, count) => (from < 0 && step < 0 ? count - 1 : (from + step + count) % count);

/** Lets Tab and the arrow keys go round the controls of the open screen. Returns whether the key was used. */
export function moveFocus(root, event) {
  const step = focusStep(event, Boolean(event.target.matches?.('input')));
  if (step === 0) return false;
  const controls = [...root.querySelectorAll('.screen:not([hidden]) :is(button, input)')].filter((control) => control.offsetParent);
  if (controls.length === 0) return false;
  controls[nextIndex(controls.indexOf(document.activeElement), step, controls.length)].focus();
  event.preventDefault();
  return true;
}
