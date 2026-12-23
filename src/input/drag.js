import { clamp } from '../core/math.js';

const RANGE = 70;

/** One finger sliding sideways on any tracked element steers, so a held button can steer too. */
export function createDragSteering() {
  let pointer = null;
  let startX = 0;

  const state = {
    steer: 0,
    release() {
      pointer = null;
      state.steer = 0;
    },
    track(element) {
      element.addEventListener('pointerdown', (event) => {
        if (event.pointerType !== 'touch' || pointer !== null) return;
        pointer = event.pointerId;
        startX = event.clientX;
      });
      element.addEventListener('pointermove', (event) => {
        if (event.pointerId === pointer) state.steer = clamp((event.clientX - startX) / RANGE, -1, 1);
      });
      const end = (event) => event.pointerId === pointer && state.release();
      element.addEventListener('pointerup', end);
      element.addEventListener('pointercancel', end);
    },
  };
  return state;
}
