import { CAR, HANDLING, HITS, ROAD } from '../config.js';
import { clamp } from '../core/math.js';
import { footprint } from './catalog.js';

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
 * { s, x, angle, halfWidth, halfLength, height }. True when they touch anywhere along the way: at some moment no
 * side of either box separates them.
 */
export function sweptHit(obstacle, s0, x0, y0, s1, x1, y1) {
  if (Math.min(y0, y1) > obstacle.height - CLEARANCE) return false;
  const { angle, halfWidth, halfLength } = obstacle;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const slant = Math.abs(sin);
  const level = Math.abs(cos);
  const ds0 = s0 - obstacle.s;
  const dx0 = x0 - obstacle.x;
  const ds1 = s1 - obstacle.s;
  const dx1 = x1 - obstacle.x;
  axis.near = 0;
  axis.far = 1;
  return (
    clip(ds0, ds1, halfLength * level + halfWidth * slant + CAR_HALF_LENGTH) &&
    clip(dx0, dx1, halfWidth * level + halfLength * slant + CAR_HALF_WIDTH) &&
    clip(ds0 * cos - dx0 * sin, ds1 * cos - dx1 * sin, halfLength + CAR_HALF_LENGTH * level + CAR_HALF_WIDTH * slant) &&
    clip(ds0 * sin + dx0 * cos, ds1 * sin + dx1 * cos, halfWidth + CAR_HALF_WIDTH * level + CAR_HALF_LENGTH * slant)
  );
}

/**
 * Shortest move (target.s, target.x) that takes an obstacle out of a car at (s, x, y) without leaving the road.
 * False when they do not overlap.
 */
export function separation(obstacle, s, x, y, target) {
  if (y > obstacle.height - CLEARANCE) return false;
  const { angle, halfWidth, halfLength } = obstacle;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const slant = Math.abs(sin);
  const level = Math.abs(cos);
  const ds = obstacle.s - s;
  const dx = obstacle.x - x;
  const roadEdge = Math.max(ROAD.halfWidth, Math.abs(obstacle.x));
  let shortest = Infinity;
  const measure = (alongS, alongX, reach) => {
    const distance = ds * alongS + dx * alongX;
    const depth = reach - Math.abs(distance);
    if (depth <= 0) return false;
    const push = distance < 0 ? -depth : depth;
    if (depth < shortest && Math.abs(obstacle.x + push * alongX) <= roadEdge) {
      shortest = depth;
      target.s = push * alongS;
      target.x = push * alongX;
    }
    return true;
  };
  return (
    measure(1, 0, halfLength * level + halfWidth * slant + CAR_HALF_LENGTH) &&
    measure(0, 1, halfWidth * level + halfLength * slant + CAR_HALF_WIDTH) &&
    measure(cos, -sin, halfLength + CAR_HALF_LENGTH * level + CAR_HALF_WIDTH * slant) &&
    measure(sin, cos, halfWidth + CAR_HALF_WIDTH * level + CAR_HALF_LENGTH * slant)
  );
}

const extent = {};

/**
 * How a car at x gets around the obstacle it just hit: `away` is the free side (-1 left, 1 right), `shift` the
 * metres needed to clear it, `bite` 0 (glancing) .. 1 (head-on).
 */
export function deflection(obstacle, x, target) {
  const reach = footprint(obstacle.type, obstacle.angle, extent).halfX + CAR_HALF_WIDTH;
  const toLeft = x - (obstacle.x - reach);
  const toRight = obstacle.x + reach - x;
  const leftBlocked = x - toLeft < -HANDLING.edge;
  const rightBlocked = x + toRight > HANDLING.edge;
  if (leftBlocked !== rightBlocked) target.away = leftBlocked ? 1 : -1;
  else target.away = toRight < toLeft ? 1 : -1;
  target.shift = target.away > 0 ? toRight : toLeft;
  target.bite = clamp(target.shift / HITS.fullBiteOverlap, 0, 1);
  return target;
}
