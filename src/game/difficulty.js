import { clamp, lerp, smoothstep } from '../core/math.js';
import { RULES } from '../config.js';

const FULL_DIFFICULTY_TIME = 300;
const FULL_DIFFICULTY_DISTANCE = 18000;
const WAVE_SPEED = [54, 71];
const WAVE_RAMP_SECONDS = 7;
const CHECKPOINT_PACE = [65, 73];
const RUBBER_BAND_GAP = 105;
const RUBBER_BAND_GAIN = 0.4;
const CLOSE_GAP = 60;
const CLOSE_EASING = 0.9;

export const WAVE_MAX_GAP = 260;

export const difficultyAt = (time, distance) =>
  clamp(0.5 * (time / FULL_DIFFICULTY_TIME) + 0.5 * (distance / FULL_DIFFICULTY_DISTANCE), 0, 1);

/** Seconds granted for a leg of the given length; the pace expected of the driver rises with difficulty. */
export const checkpointBonus = (legLength, difficulty) =>
  Math.ceil(legLength / lerp(CHECKPOINT_PACE[0], CHECKPOINT_PACE[1], difficulty));

export function waveSpeed(gap, difficulty, lapTime) {
  let speed = lerp(WAVE_SPEED[0], WAVE_SPEED[1], difficulty);
  speed *= lerp(0.5, 1, smoothstep(0, WAVE_RAMP_SECONDS, lapTime));
  if (gap > RUBBER_BAND_GAP) return speed + (gap - RUBBER_BAND_GAP) * RUBBER_BAND_GAIN;
  return gap < CLOSE_GAP ? speed * CLOSE_EASING : speed;
}

export const waveProximity = (gap) => clamp(1 - gap / RULES.wavePanicGap, 0, 1);
