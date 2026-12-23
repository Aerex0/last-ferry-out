import { CHASE_CAMERA } from '../config.js';
import { clamp, lerp, smoothstep } from '../core/math.js';
import { createShot } from './shots.js';
import { createSpring } from './spring.js';

const { stiffness: STIFFNESS, inertia: INERTIA, roll: ROLL, crash: CRASH } = CHASE_CAMERA;
const { distance: DISTANCE, height: HEIGHT, lookAhead: LOOK_AHEAD, lookHeight: LOOK_HEIGHT } = CHASE_CAMERA;
const { fov: FOV, fovKmh: FOV_KMH, boostFov: BOOST_FOV } = CHASE_CAMERA;
const TOP_SPEED = FOV_KMH[1] / 3.6;
const TELEPORT = 20;
const BEND_SPAN = 8;
const LOW_SPEED_LOOK = 5;
/** Any higher above a falling car, in metres, and its bumper would drop out of the frame. */
const HIGHEST_LAG = 0.25;

/** The chase view as a heavy mass on springs: it is left behind, catches up and swings wide as the car moves. */
export function createFollowRig(track) {
  const x = createSpring(STIFFNESS.sideways);
  const height = createSpring(STIFFNESS.height, HEIGHT);
  const back = createSpring(STIFFNESS.distance, DISTANCE[0]);
  const lookX = createSpring(STIFFNESS.lookSideways);
  const lookY = createSpring(STIFFNESS.height, LOOK_HEIGHT);
  const fov = createSpring(STIFFNESS.fov, FOV[0]);
  const roll = createSpring(STIFFNESS.roll);
  const shot = createShot();
  const last = { s: Infinity, speed: 0, lateralSpeed: 0 };
  const felt = { forward: 0, sideways: 0, bend: 0 };

  const snap = (view) => {
    x.snap(view.x);
    height.snap(view.y + HEIGHT);
    back.snap(DISTANCE[0]);
    lookX.snap(view.x);
    lookY.snap(view.y + LOOK_HEIGHT);
    roll.snap(0);
    last.speed = view.speed;
    last.lateralSpeed = view.lateralSpeed;
  };

  /** Accelerations in m/s²: forwards, to the right along the road, and from the road's own bend. */
  const measure = (dt, view) => {
    if (dt <= 0) return;
    const curvature = (track.yaw(view.s + BEND_SPAN) - track.yaw(view.s - BEND_SPAN)) / (2 * BEND_SPAN);
    felt.forward = clamp((view.speed - last.speed) / dt, -INERTIA.limit, INERTIA.limit);
    felt.bend = -curvature * view.speed ** 2;
    felt.sideways = clamp((view.lateralSpeed - last.lateralSpeed) / dt, -INERTIA.limit, INERTIA.limit) + felt.bend;
    last.speed = view.speed;
    last.lateralSpeed = view.lateralSpeed;
  };

  const distanceBehind = (view) => {
    const pace = smoothstep(0, TOP_SPEED, view.speed);
    const lag = felt.forward > 0 ? INERTIA.away : INERTIA.closer;
    return lerp(DISTANCE[0], DISTANCE[1], pace) + felt.forward * lag;
  };

  const lens = (view) =>
    lerp(FOV[0], FOV[1], smoothstep(FOV_KMH[0], FOV_KMH[1], view.speed * 3.6)) + (view.boosting ? BOOST_FOV : 0);

  return {
    update(dt, view) {
      if (Math.abs(view.s - last.s) > TELEPORT) snap(view);
      last.s = view.s;
      measure(dt, view);
      const crawling = 1 - smoothstep(8, 40, view.speed);

      shot.eye.s = view.s - back.update(distanceBehind(view), dt);
      shot.eye.x = x.update(view.x - felt.bend * INERTIA.swing, dt);
      shot.eye.y = Math.min(height.update(view.y + HEIGHT, dt), view.y + HEIGHT + HIGHEST_LAG);
      shot.look.s = view.s + LOOK_AHEAD;
      shot.look.x = lookX.update(view.x - Math.sin(view.yaw) * LOW_SPEED_LOOK * crawling, dt);
      shot.look.y = Math.min(lookY.update(view.y + LOOK_HEIGHT, dt), view.y + LOOK_HEIGHT + HIGHEST_LAG);
      shot.fov = fov.update(lens(view), dt);
      shot.roll = roll.update(clamp(felt.sideways * ROLL.perSideways, -ROLL.max, ROLL.max), dt);
      return shot;
    },

    /** A crash stops the car but not the camera, which rushes up to it and past its free side. */
    crash(strength, side) {
      back.velocity -= CRASH.surge * strength;
      x.velocity += CRASH.side * strength * side;
    },
  };
}
