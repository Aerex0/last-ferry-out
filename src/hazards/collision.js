import { CAR } from '../config.js';

const CAR_HALF_WIDTH = CAR.width / 2;
const CAR_HALF_LENGTH = CAR.length / 2;
const CLEARANCE = 0.1;

const axis = { near: 0, far: 1 };

const clip = (from, to, half) => {
  const delta = to - from;
  if (Math.abs(delta) < 1e-9) return Math.abs(from) <= half;
  const a = (-half - from) / delta;
  const b = (half - from) / delta;
  axis.near = Math.max(axis.near, Math.min(a, b));
  axis.far = Math.min(axis.far, Math.max(a, b));
  return axis.near <= axis.far;
};

/**
 * Swept test of the car moving from (s0, x0, y0) to (s1, x1, y1) in track space against an obstacle
 * { s, x, angle, halfWidth, halfLength, height }. True when they touch anywhere along the way.
 */
export function sweptHit(obstacle, s0, x0, y0, s1, x1, y1) {
  if (Math.min(y0, y1) > obstacle.height - CLEARANCE) return false;
  const sin = Math.sin(obstacle.angle);
  const cos = Math.cos(obstacle.angle);
  const ds0 = s0 - obstacle.s;
  const dx0 = x0 - obstacle.x;
  const ds1 = s1 - obstacle.s;
  const dx1 = x1 - obstacle.x;
  axis.near = 0;
  axis.far = 1;
  return (
    clip(ds0 * cos - dx0 * sin, ds1 * cos - dx1 * sin, obstacle.halfLength + CAR_HALF_LENGTH) &&
    clip(ds0 * sin + dx0 * cos, ds1 * sin + dx1 * cos, obstacle.halfWidth + CAR_HALF_WIDTH)
  );
}
