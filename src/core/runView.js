import { lerp } from './math.js';

/** What render modules see of the run: its live fields, with the wave blended between the last two fixed steps. */
export function createRunView(run) {
  const before = { ...run.wave };
  const wave = { ...run.wave };

  return {
    view: Object.create(run, { wave: { value: wave } }),
    /** Call before each fixed step. */
    remember: () => Object.assign(before, run.wave),
    /** alpha 0 shows the state before the last step, 1 the state after it. */
    update(alpha) {
      for (const field in wave) wave[field] = lerp(before[field], run.wave[field], alpha);
    },
  };
}
