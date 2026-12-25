import { clamp, lerp, smoothstep } from '../core/math.js';

const LOOK_BACK = { distance: 5.9, height: 1.6, ahead: -24, lookHeight: 2.2, fov: 54 };
const ORBIT = { angle: 0.66, sway: 0.2, swayRate: 0.17, distance: 8.9, height: 0.95, lookHeight: 0.75, fov: 36, aside: 0.24 };
const CAUGHT = { ahead: 13, side: 5, height: 1.6, rise: 2.6, drift: 3, lookBehind: 8, lookHeight: 3, fov: 56 };

/** Metres from the car along the road, and metres right of the road's middle: the car on the left, the ferry behind it. */
const ARRIVED = { behind: 8.6, x: 2.9, height: 2.05, ahead: 52, lookX: -26, lookHeight: 4.2, fov: 42, sway: 0.5, swayRate: 0.22, portraitLift: 13 };

const createPoint = () => ({ s: 0, x: 0, y: 0 });

/** Where the camera stands and looks in track space, lens and tilt; aside turns the view off the car, in radians. */
export const createShot = () => ({ eye: createPoint(), look: createPoint(), fov: 50, roll: 0, aside: 0 });

const blendPoint = (target, from, to, t) => {
  target.s = lerp(from.s, to.s, t);
  target.x = lerp(from.x, to.x, t);
  target.y = lerp(from.y, to.y, t);
};

export function blendShots(target, from, to, t) {
  blendPoint(target.eye, from.eye, to.eye, t);
  blendPoint(target.look, from.look, to.look, t);
  for (const field of ['fov', 'roll', 'aside']) target[field] = lerp(from[field], to[field], t);
  return target;
}

export function lookBackShot(shot, view) {
  shot.eye.s = view.s + LOOK_BACK.distance;
  shot.eye.x = view.x;
  shot.eye.y = view.y + LOOK_BACK.height;
  shot.look.s = view.s + LOOK_BACK.ahead;
  shot.look.x = view.x;
  shot.look.y = LOOK_BACK.lookHeight;
  shot.fov = LOOK_BACK.fov;
  shot.roll = 0;
  shot.aside = 0;
  return shot;
}

/** Slow pass behind the parked car, which stands right of the title text on a wide screen. */
export function titleShot(shot, view, time, aspect) {
  const angle = ORBIT.angle + ORBIT.sway * Math.sin(time * ORBIT.swayRate);
  shot.eye.s = view.s - Math.cos(angle) * ORBIT.distance;
  shot.eye.x = view.x + Math.sin(angle) * ORBIT.distance;
  shot.eye.y = ORBIT.height;
  shot.look.s = view.s;
  shot.look.x = view.x;
  shot.look.y = ORBIT.lookHeight;
  shot.fov = ORBIT.fov;
  shot.roll = 0;
  shot.aside = ORBIT.aside * clamp((aspect - 1) / 0.6, 0, 1);
  return shot;
}

/** Beside the parked car at the ferry terminal, with the ship and the low sun beyond it. On an upright screen the results stand above them. */
export function arrivedShot(shot, view, time, aspect) {
  const sway = ARRIVED.sway * Math.sin(time * ARRIVED.swayRate);
  shot.eye.s = view.s - ARRIVED.behind;
  shot.eye.x = ARRIVED.x + sway;
  shot.eye.y = ARRIVED.height + 0.2 * sway;
  shot.look.s = view.s + ARRIVED.ahead;
  shot.look.x = ARRIVED.lookX;
  shot.look.y = ARRIVED.lookHeight + ARRIVED.portraitLift * clamp(1.4 - aspect, 0, 0.8);
  shot.fov = ARRIVED.fov;
  shot.roll = 0;
  shot.aside = 0;
  return shot;
}

/** Ahead of the car as the wave rolls over it; side is the open side of the road, -1 or 1. */
export function caughtShot(shot, view, time, side) {
  const progress = smoothstep(0, 0.5, time);
  shot.eye.s = view.s + CAUGHT.ahead + progress * CAUGHT.drift;
  shot.eye.x = view.x + side * CAUGHT.side * (1 - 0.5 * progress);
  shot.eye.y = CAUGHT.height + progress * CAUGHT.rise;
  shot.look.s = view.s - CAUGHT.lookBehind;
  shot.look.x = view.x;
  shot.look.y = CAUGHT.lookHeight;
  shot.fov = CAUGHT.fov;
  shot.roll = 0;
  shot.aside = 0;
  return shot;
}
