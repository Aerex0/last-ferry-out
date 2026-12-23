import { lerp } from '../core/math.js';

const BLENDED = [
  's', 'x', 'y', 'yaw', 'speed', 'lateralSpeed', 'verticalSpeed', 'steer', 'throttle', 'brake', 'rpm', 'boost',
  'slip', 'compression', 'waterDepth', 'stun',
];
const LATEST = ['gear', 'boosting', 'drifting', 'grounded'];
const AXES = ['x', 'y', 'z'];
const COMPONENTS = ['x', 'y', 'z', 'w'];
const WHEEL_FIELDS = ['height', 'steer', 'spin'];

const createSnapshot = () => ({
  position: {},
  orientation: {},
  wheels: Array.from({ length: 4 }, () => ({})),
});

const blendFields = (fields, target, from, to, alpha) => {
  for (const field of fields) target[field] = lerp(from[field], to[field], alpha);
};

const blendOrientation = (target, from, to, alpha) => {
  const dot = from.x * to.x + from.y * to.y + from.z * to.z + from.w * to.w;
  const sign = dot < 0 ? -1 : 1;
  let lengthSquared = 0;
  for (const key of COMPONENTS) {
    target[key] = lerp(from[key] * sign, to[key], alpha);
    lengthSquared += target[key] ** 2;
  }
  const scale = 1 / Math.sqrt(lengthSquared);
  for (const key of COMPONENTS) target[key] *= scale;
};

const blend = (target, from, to, alpha) => {
  blendFields(BLENDED, target, from, to, alpha);
  for (const field of LATEST) target[field] = to[field];
  blendFields(AXES, target.position, from.position, to.position, alpha);
  blendOrientation(target.orientation, from.orientation, to.orientation, alpha);
  for (let i = 0; i < target.wheels.length; i++) {
    blendFields(WHEEL_FIELDS, target.wheels[i], from.wheels[i], to.wheels[i], alpha);
  }
};

/** What render modules see: the player's public fields, blended between the last two fixed steps. */
export function createPlayerView(player) {
  const before = createSnapshot();
  const view = createSnapshot();

  /** Call before each fixed step. */
  const remember = () => blend(before, player, player, 1);
  /** alpha 0 shows the state before the last step, 1 the state after it. */
  const update = (alpha) => blend(view, before, player, alpha);

  remember();
  update(1);
  return { view, remember, update };
}
