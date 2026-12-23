import { CHASE_CAMERA } from '../config.js';
import { valueNoise } from '../core/math.js';

const { rumble: RUMBLE, jolt: JOLT } = CHASE_CAMERA;
const RADIANS = Math.PI / 180;
const FULL_CIRCLE = Math.PI * 2;

/** Road buzz that grows with pace, plus short jolts that ring out like a stiff mount. */
export function createShake() {
  const offset = { x: 0, y: 0, pitch: 0, roll: 0 };
  let time = 0;
  let strength = 0;
  let age = 0;
  let side = 1;

  const ringing = () => strength * Math.exp(-JOLT.fade * age);

  const buzz = (pace) => {
    const [slow, fast] = RUMBLE.hertz;
    const amount = pace * pace;
    offset.x = valueNoise(time * slow, 1) * 0.4 * RUMBLE.metres * amount;
    offset.y = (valueNoise(time * slow, 2) + 0.5 * valueNoise(time * fast, 3)) * RUMBLE.metres * amount;
    offset.pitch = valueNoise(time * fast, 4) * RUMBLE.degrees * RADIANS * amount;
    offset.roll = valueNoise(time * slow, 5) * 0.5 * RUMBLE.degrees * RADIANS * amount;
  };

  const ring = () => {
    const level = ringing();
    if (level < 0.005) return;
    const [slow, fast] = JOLT.hertz;
    const main = Math.sin(age * slow * FULL_CIRCLE) * level;
    const cross = Math.sin(age * fast * FULL_CIRCLE) * level;
    offset.y -= main * JOLT.metres;
    offset.x += cross * side * 0.5 * JOLT.metres;
    offset.pitch -= cross * 0.6 * JOLT.degrees * RADIANS;
    offset.roll += main * side * JOLT.degrees * RADIANS;
  };

  return {
    /** strength 0..1; from is the side it came from, -1 left or 1 right. */
    hit(next, from = 1) {
      if (next <= ringing()) return;
      strength = Math.min(1, next);
      side = from;
      age = 0;
    },
    /** pace 0..1 is how fast the road rushes by. */
    update(dt, pace) {
      time += dt;
      age += dt;
      buzz(pace);
      ring();
      return offset;
    },
  };
}
