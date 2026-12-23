import { HANDLING } from '../config.js';
import { clamp, valueNoise } from '../core/math.js';

const { waves: WAVES, ridge: RIDGE, fullEffectSpeed: FULL_EFFECT_SPEED } = HANDLING.road;
const RIDGE_PLACE = 11;
const RIDGE_SIZE = 12;

function ridgeHeight(s) {
  const cell = Math.floor(s / RIDGE.spacing);
  const room = RIDGE.spacing - RIDGE.length;
  const start = (cell + 0.5) * RIDGE.spacing + (valueNoise(cell, RIDGE_PLACE) * room) / 2;
  const across = (s - start) / RIDGE.length + 0.5;
  if (across <= 0 || across >= 1) return 0;
  return RIDGE.height * valueNoise(cell, RIDGE_SIZE) * 0.5 * (1 - Math.cos(across * Math.PI * 2));
}

/** Height of the road under a wheel in metres, around 0; side is -1 for the left wheels and 1 for the right. */
export function roadHeight(s, side, speed) {
  let height = ridgeHeight(s);
  for (let i = 0; i < WAVES.length; i++) {
    const [length, size] = WAVES[i];
    // Both sides share the longest wave, so the car heaves over it instead of swaying.
    const seed = i === 0 ? 0 : i * 2 + side;
    height += size * valueNoise(s / length, seed);
  }
  return height * clamp(speed / FULL_EFFECT_SPEED, 0, 1);
}
