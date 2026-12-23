import { RULES } from '../config.js';
import { clamp, lerp, smoothstep } from '../core/math.js';
import { LAP_LENGTH, LEGS } from '../world/route.js';

/** 0..1, a function of the distance covered only, so every run ramps the same way. */
export const difficultyAt = (distance) => clamp(distance / (LAP_LENGTH * RULES.difficultyLaps), 0, 1);

const paceAt = (difficulty) => lerp(RULES.checkpointPace[0], RULES.checkpointPace[1], difficulty);

export const startTimer = () => Math.ceil(LEGS[0].length / paceAt(0)) + RULES.startSlackSeconds;

export const checkpointBonus = (legLength, difficulty) => Math.ceil(legLength / paceAt(difficulty));

export function waveSpeed(gap, difficulty, lapTime) {
  const launch = lerp(0.5, 1, smoothstep(0, RULES.launchSeconds, lapTime));
  const speed = lerp(RULES.waveSpeed[0], RULES.waveSpeed[1], difficulty) * launch;
  const easing = gap < RULES.closeGap ? RULES.closeEasing : 1;
  return speed * easing + Math.max(0, gap - RULES.surgeGap) * RULES.surgeGain;
}

export const waveProximity = (gap) => clamp(1 - gap / RULES.wavePanicGap, 0, 1);
