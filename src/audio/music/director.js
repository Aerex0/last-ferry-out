import { clamp, damp, lerp, smoothstep } from '../../core/math.js';
import { FINAL_STRETCH, MOVEMENTS } from './score.js';

const RISE = 1.1;
const FALL = 0.22;
const QUIET = { percussion: 0, ostinato: 0, melody: 0, drive: 0, pad: 1 };
const QUIET_MOVEMENTS = ['title', 'escaped', 'lost'];

export const LAYERS = Object.keys(QUIET);
export const isQuiet = (name) => QUIET_MOVEMENTS.includes(name);

/** 0..1: how hard the score plays. The wave behind counts most, then the way already made, then the last stretch. */
export function targetIntensity({ progress, difficulty, wave }) {
  const journey = 0.2 + 0.22 * progress + 0.08 * difficulty;
  const chase = 0.6 * smoothstep(0, 0.85, wave.proximity);
  const finale = 0.36 * smoothstep(FINAL_STRETCH - 0.02, 0.96, progress);
  return clamp(journey + chase + finale, 0, 1);
}

/** Pressure is felt at once and forgotten slowly. */
export const easeIntensity = (current, target, dt) => damp(current, target, target > current ? RISE : FALL, dt);

export function layerLevels(quiet, intensity) {
  if (quiet) return QUIET;
  return {
    percussion: lerp(0.6, 1, smoothstep(0.1, 0.6, intensity)),
    ostinato: lerp(0.72, 1, smoothstep(0.1, 0.7, intensity)),
    melody: smoothstep(0.24, 0.55, intensity),
    drive: smoothstep(0.5, 0.85, intensity),
    pad: 0.45 * (1 - smoothstep(0.3, 0.6, intensity)),
  };
}

export function chooseMovement({ phase, outcome, progress }, zone) {
  if (phase === 'title') return 'title';
  if (phase === 'over') return outcome === 'escaped' ? 'escaped' : 'lost';
  if (progress >= FINAL_STRETCH) return 'finale';
  return zone in MOVEMENTS ? zone : 'downtown';
}

/** Position in a movement after `bars` bars: past the end it repeats from the loop point. */
export function barAt({ bars, loopFrom }, count) {
  if (count < bars.length) return count;
  return loopFrom + ((count - loopFrom) % (bars.length - loopFrom));
}
