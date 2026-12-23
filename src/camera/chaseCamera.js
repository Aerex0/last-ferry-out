import { CHASE_CAMERA } from '../config.js';
import { clamp, damp, lerp, smoothstep } from '../core/math.js';
import { zoneAt } from '../world/route.js';
import { createShake } from './shake.js';
import { createSpring } from './spring.js';

const LOOK_BACK = { distance: 5.6, height: 2.2, ahead: -24, lookHeight: 1.4 };
const ORBIT = { angle: 0.62, sway: 0.3, distance: 5.4, height: 0.95, lookHeight: 0.55, fov: 44 };
const CAUGHT = { ahead: 13, side: 5, height: 1.6, rise: 2.6, drift: 3, lookBehind: 8, lookHeight: 3, fov: 62 };
const LOW_SPEED_LOOK = 6;
const TELEPORT = 20;
const PORTRAIT = { distance: 0.5, fov: 18 };

export function createChaseCamera({ camera, track, events }) {
  const { distance, height, lookAhead, lookHeight, fov, fovKmh, boostPunch, stiffness } = CHASE_CAMERA;
  const rig = {
    x: createSpring(stiffness.lateral),
    height: createSpring(stiffness.height, height),
    back: createSpring(stiffness.distance, distance[0]),
    lookX: createSpring(stiffness.lookAt),
    lookY: createSpring(stiffness.lookAt, lookHeight),
    fov: createSpring(stiffness.fov, fov[0]),
    punch: createSpring(stiffness.pull),
    wall: createSpring(stiffness.pull, 1),
  };
  const shake = createShake();
  const position = { x: 0, y: 0, z: 0 };
  const target = { x: 0, y: 0, z: 0 };
  const eye = { s: 0, x: 0, y: 0 };
  const look = { s: 0, x: 0, y: 0 };
  let lastS = Infinity;
  let time = 0;
  let orbit = 1;
  let caughtTime = 0;
  let side = 1;

  events.on('impact', ({ heavy }) => shake.hit(heavy ? 1 : 0.35));
  events.on('land', ({ force }) => shake.hit(clamp(force / 22, 0, 0.7)));
  events.on('debrisLand', ({ size = 1, distance: metres }) => {
    shake.hit(clamp(1 - metres / 50, 0, 1) * clamp(size * 0.2, 0.08, 0.5));
  });

  const snap = (view) => {
    rig.x.snap(view.x);
    rig.height.snap(view.y + height);
    rig.back.snap(distance[0]);
    rig.lookX.snap(view.x);
    rig.lookY.snap(view.y + lookHeight);
    rig.wall.snap(1);
  };

  const chase = (dt, view, portrait) => {
    const pace = smoothstep(0, fovKmh[1] / 3.6, view.speed);
    const slow = 1 - smoothstep(8, 40, view.speed);
    const back = lerp(distance[0], distance[1], pace) * (1 + portrait * PORTRAIT.distance);
    eye.s = view.s - rig.back.update(back, dt);
    eye.x = rig.x.update(view.x, dt);
    eye.y = rig.height.update(view.y + height, dt);
    look.s = view.s + lookAhead;
    look.x = rig.lookX.update(view.x - Math.sin(view.yaw) * LOW_SPEED_LOOK * slow, dt);
    look.y = rig.lookY.update(view.y + lookHeight, dt);
  };

  const lookBack = (view) => {
    eye.s = view.s + LOOK_BACK.distance;
    eye.x = view.x;
    eye.y = view.y + LOOK_BACK.height;
    look.s = view.s + LOOK_BACK.ahead;
    look.x = view.x;
    look.y = LOOK_BACK.lookHeight;
  };

  const titleOrbit = (view) => {
    const angle = orbit * (ORBIT.angle + ORBIT.sway * Math.sin(time * 0.17));
    const radius = lerp(view.s - eye.s, ORBIT.distance, orbit);
    eye.s = view.s - Math.cos(angle) * radius;
    eye.x = lerp(eye.x, view.x, orbit) + Math.sin(angle) * radius;
    eye.y = lerp(eye.y, ORBIT.height, orbit);
    look.s = lerp(look.s, view.s, orbit);
    look.y = lerp(look.y, ORBIT.lookHeight, orbit);
  };

  const caughtShot = (view) => {
    const progress = smoothstep(0, 0.5, caughtTime);
    eye.s = view.s + CAUGHT.ahead + progress * CAUGHT.drift;
    eye.x = view.x + side * CAUGHT.side * (1 - 0.5 * progress);
    eye.y = CAUGHT.height + progress * CAUGHT.rise;
    look.s = view.s - CAUGHT.lookBehind;
    look.x = view.x;
    look.y = CAUGHT.lookHeight;
  };

  const keepInside = (dt, view) => {
    const corridor = zoneAt(eye.s) === 'tunnel' ? CHASE_CAMERA.tunnel : CHASE_CAMERA.street;
    const reach = Math.abs(eye.x) > corridor.halfWidth ? corridor.halfWidth / Math.abs(eye.x) : 1;
    const pull = rig.wall.update(reach, dt);
    eye.s = lerp(view.s, eye.s, pull);
    eye.x = clamp(eye.x * pull, -corridor.halfWidth, corridor.halfWidth);
    eye.y = Math.min(eye.y, corridor.ceiling);
  };

  const fieldOfView = (dt, view, caught, portrait) => {
    const speedFov = lerp(fov[0], fov[1], smoothstep(fovKmh[0], fovKmh[1], view.speed * 3.6));
    const wide = rig.fov.update(speedFov, dt) + rig.punch.update(view.boosting ? boostPunch : 0, dt);
    if (caught) return CAUGHT.fov + portrait * PORTRAIT.fov;
    return lerp(wide, ORBIT.fov, orbit) + portrait * PORTRAIT.fov;
  };

  const apply = (offset, degrees) => {
    track.toWorld(eye.s, eye.x, eye.y, position);
    track.toWorld(look.s, look.x, look.y, target);
    camera.position.set(position.x, position.y, position.z);
    camera.lookAt(target.x, target.y, target.z);
    camera.translateX(offset.x);
    camera.translateY(offset.y);
    camera.rotateZ(offset.roll);
    if (Math.abs(camera.fov - degrees) > 0.01) {
      camera.fov = degrees;
      camera.updateProjectionMatrix();
    }
  };

  return {
    update(dt, view, run, input) {
      const title = run.phase === 'title';
      const caught = run.phase === 'over' && run.outcome === 'caught';
      const portrait = clamp(1 - camera.aspect, 0, 1);
      time += dt;
      orbit = damp(orbit, title ? 1 : 0, 2.4, dt);
      if (Math.abs(view.s - lastS) > TELEPORT) snap(view);
      lastS = view.s;
      if (!caught) {
        caughtTime = 0;
        side = view.x > 0 ? -1 : 1;
      } else {
        caughtTime += dt;
      }

      chase(dt, view, portrait);
      if (caught) caughtShot(view);
      else if (input.lookBack && !title) lookBack(view);
      else if (orbit > 0.001) titleOrbit(view);
      keepInside(dt, view);

      const pace = smoothstep(30, fovKmh[1] / 3.6, view.speed) * (1 - orbit);
      apply(shake.update(dt, pace), fieldOfView(dt, view, caught, portrait));
    },
  };
}
