import { nearestOccurrence } from '../landmarks/landmarkPlan.js';

const START_WINDOW = 80;

/**
 * Decides when scripted moments play. Each moment has `at` (lap position of the trigger) and `cues`
 * sorted by time. A moment plays once per lap and is armed again whenever the player is before its trigger.
 */
export function createMomentClock(moments) {
  const states = moments.map(() => ({ base: NaN, time: 0, playing: false, cue: 0 }));

  const arm = (state, base) => {
    state.base = base;
    state.time = 0;
    state.playing = false;
    state.cue = 0;
  };

  /** Calls onCue(moment, state, cue) for every cue passed during this step. */
  const advance = (dt, s, onCue) => {
    for (let i = 0; i < moments.length; i++) {
      const moment = moments[i];
      const state = states[i];
      const base = nearestOccurrence(moment.at, s);
      if (base !== state.base || s < base) arm(state, base);
      if (!state.playing && s >= base && s < base + START_WINDOW) state.playing = true;
      if (!state.playing) continue;
      state.time += dt;
      while (state.cue < moment.cues.length && moment.cues[state.cue].time <= state.time) onCue(moment, state, moment.cues[state.cue++]);
    }
  };

  return { states, advance };
}
