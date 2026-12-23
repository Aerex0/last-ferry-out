import { CHASE_CAMERA } from '../config.js';
import { lerp } from '../core/math.js';

const hash = (n) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};

/** Smooth 1D value noise in -1..1. */
export function noise(t, seed) {
  const cell = Math.floor(t);
  const f = t - cell;
  return lerp(hash(cell + seed * 57), hash(cell + 1 + seed * 57), f * f * (3 - 2 * f));
}

/** Speed rumble plus an impact jolt that dies away exponentially. */
export function createShake() {
  const { position, degrees, decay, frequency } = CHASE_CAMERA.shake;
  const offset = { x: 0, y: 0, roll: 0 };
  let impact = 0;
  let time = 0;

  return {
    hit(strength) {
      impact = Math.min(1, Math.max(impact, strength));
    },
    update(dt, pace) {
      time += dt * frequency;
      impact *= Math.exp(-decay * dt);
      const metres = lerp(position[0] * pace, position[1], impact);
      offset.x = noise(time, 1) * metres;
      offset.y = noise(time, 2) * metres;
      offset.roll = noise(time, 3) * lerp(degrees[0] * pace, degrees[1], impact) * (Math.PI / 180);
      return offset;
    },
  };
}
