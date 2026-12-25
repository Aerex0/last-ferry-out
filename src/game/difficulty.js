import { RULES } from '../config.js';
import { clamp, lerp, smoothstep } from '../core/math.js';
import { LAP_LENGTH } from '../world/route.js';

/** 0..1, a function of the distance covered only, so every run ramps the same way. */
export const difficultyAt = (distance) => clamp(distance / (LAP_LENGTH * RULES.difficultyLaps), 0, 1);

const paceAt = (difficulty) => lerp(RULES.checkpointPace[0], RULES.checkpointPace[1], difficulty);

/** Seconds for the metres to the first checkpoint. */
export const startTimer = (metres) => Math.ceil(metres / paceAt(0)) + RULES.startSlackSeconds;

/** Seconds added at a checkpoint for the metres to the next one. */
export const checkpointBonus = (metres, difficulty) => Math.ceil(metres / paceAt(difficulty));

/** Metres behind the car up to which the collapse catches up at s. */
export function catchUpGap(s) {
  const lapS = s % LAP_LENGTH;
  return RULES.surges.find(({ from, to }) => lapS >= from && lapS < to)?.gap ?? RULES.calmGap;
}

/** The speed the collapse strives for while the car is at s, `gap` metres ahead of it. */
export function waveSpeed({ s, gap, difficulty, lapTime, isResting }) {
  const launch = lerp(0.5, 1, smoothstep(0, RULES.launchSeconds, lapTime));
  const pace = lerp(RULES.waveSpeed[0], RULES.waveSpeed[1], difficulty * (2 - difficulty)) * launch;
  const easing = lerp(1, RULES.closeEasing, smoothstep(...RULES.closeGap, gap));
  const catchUp = Math.max(0, gap - (isResting ? RULES.calmGap : catchUpGap(s))) * RULES.catchUpGain;
  return Math.min(RULES.topWaveSpeed, pace * easing + catchUp) - (isResting ? RULES.restSlowdown : 0);
}

export const waveProximity = (gap) => clamp(1 - gap / RULES.wavePanicGap, 0, 1);
