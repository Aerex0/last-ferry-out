import { lerp } from '../core/math.js';

const SAMPLE_SPACING = 4;
const MAX_YAW = 0.55;

const yawAt = (s) => {
  const easeIn = Math.min(1, s / 300);
  return MAX_YAW * easeIn * (0.65 * Math.sin(s / 290) + 0.35 * Math.sin(s / 127 + 1.3));
};

/**
 * Maps track space (s metres along the route, x metres right of centre, y up) to world space.
 * Yaw follows three.js: rotation.y = yaw on an object whose forward is -Z.
 */
export function createTrack() {
  const xs = [0];
  const zs = [0];

  const extendTo = (index) => {
    while (xs.length <= index) {
      const last = xs.length - 1;
      const yaw = yawAt((last + 0.5) * SAMPLE_SPACING);
      xs.push(xs[last] - Math.sin(yaw) * SAMPLE_SPACING);
      zs.push(zs[last] - Math.cos(yaw) * SAMPLE_SPACING);
    }
  };

  const centre = (s, target) => {
    if (s < 0) {
      target.x = 0;
      target.z = -s;
      return target;
    }
    const index = Math.floor(s / SAMPLE_SPACING);
    extendTo(index + 1);
    const t = s / SAMPLE_SPACING - index;
    target.x = lerp(xs[index], xs[index + 1], t);
    target.z = lerp(zs[index], zs[index + 1], t);
    return target;
  };

  return {
    yaw: (s) => (s < 0 ? 0 : yawAt(s)),

    /** Writes world x/y/z into target (any object with x, y, z, e.g. a Vector3) and returns it. */
    toWorld(s, x, y, target) {
      const yaw = s < 0 ? 0 : yawAt(s);
      centre(s, target);
      target.x += Math.cos(yaw) * x;
      target.z -= Math.sin(yaw) * x;
      target.y = y;
      return target;
    },
  };
}
