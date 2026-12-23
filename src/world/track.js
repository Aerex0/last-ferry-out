import { lerp } from '../core/math.js';
import { createRoadSpline } from './roadSpline.js';
import { LAP_LENGTH } from './route.js';

const SAMPLE_SPACING = 2;

/**
 * Maps track space (s metres along the route, x metres right of centre, y up) to world space.
 * Yaw follows three.js: rotation.y = yaw on an object whose forward is -Z.
 */
export function createTrack() {
  const { count, step, yaw: headings, x: xs, z: zs } = createRoadSpline(LAP_LENGTH, SAMPLE_SPACING);
  const lapX = xs[count];
  const lapZ = zs[count];

  const yaw = (s) => {
    const position = (s - Math.floor(s / LAP_LENGTH) * LAP_LENGTH) / step;
    const index = Math.min(count - 1, Math.floor(position));
    return lerp(headings[index], headings[(index + 1) % count], position - index);
  };

  return {
    yaw,

    /** Writes world x/y/z into target (any object with x, y, z, e.g. a Vector3) and returns it. */
    toWorld(s, x, y, target) {
      const lap = Math.floor(s / LAP_LENGTH);
      const position = (s - lap * LAP_LENGTH) / step;
      const index = Math.min(count - 1, Math.floor(position));
      const t = position - index;
      const heading = lerp(headings[index], headings[(index + 1) % count], t);
      target.x = lap * lapX + lerp(xs[index], xs[index + 1], t) + Math.cos(heading) * x;
      target.y = y;
      target.z = lap * lapZ + lerp(zs[index], zs[index + 1], t) - Math.sin(heading) * x;
      return target;
    },
  };
}
