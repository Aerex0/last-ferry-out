import { CAR, CHASE_CAMERA } from '../config.js';
import { clamp, damp, lerp, smoothstep } from '../core/math.js';
import { zoneAt } from '../world/route.js';
import { createFollowRig } from './followRig.js';
import { createShake } from './shake.js';
import { arrivedShot, blendShots, caughtShot, createShot, lookBackShot, titleShot } from './shots.js';
import { createSpring } from './spring.js';

const PORTRAIT = { distance: 0.5, fov: 18 };
const HARDEST_LANDING = 7;
const DEBRIS_REACH = 90;
/** How strongly the edge of a loose block in the road shakes the camera, compared with a crash. */
const CRACK_SHAKE = 0.13;
const ORBIT_FADE = 2.4;
/** Seconds in which the camera swings round to the ferry after the escape. */
const ARRIVAL_SWING = 3.6;
const RADIANS = Math.PI / 180;

export function createChaseCamera({ camera, track, events }) {
  const rig = createFollowRig(track);
  const shake = createShake();
  const wall = createSpring(CHASE_CAMERA.stiffness.wall, 1);
  const blended = createShot();
  const other = createShot();
  const position = { x: 0, y: 0, z: 0 };
  const target = { x: 0, y: 0, z: 0 };
  let time = 0;
  let orbit = 1;
  let arrival = 0;
  let caughtTime = 0;
  let openSide = 1;
  let carX = 0;

  events.on('impact', ({ heavy, strength = 1, x = 0 }) => {
    const side = Math.sign(x - carX) || 1;
    shake.hit(heavy ? 0.55 + 0.45 * strength : 0.3, side);
    if (heavy) rig.crash(strength, side);
  });
  events.on('land', ({ force }) => shake.hit(clamp(force / HARDEST_LANDING, 0, 1) * 0.8));
  events.on('jolt', ({ strength, side }) => shake.hit(CRACK_SHAKE * strength, side));
  events.on('debrisLand', ({ size = 1, distance }) => {
    const nearness = clamp(1 - distance / DEBRIS_REACH, 0, 1);
    shake.hit(nearness ** 2 * clamp(size * 0.35, 0.1, 0.8));
  });

  const chooseShot = (dt, view, run, input) => {
    const title = run.phase === 'title';
    const caught = run.phase === 'over' && run.outcome === 'caught';
    const escaped = run.phase === 'over' && run.outcome === 'escaped';
    orbit = damp(orbit, title ? 1 : 0, ORBIT_FADE, dt);
    arrival = escaped ? Math.min(1, arrival + dt / ARRIVAL_SWING) : damp(arrival, 0, ORBIT_FADE, dt);
    caughtTime = caught ? caughtTime + dt : 0;
    if (!caught) openSide = view.x > 0 ? -1 : 1;

    const follow = rig.update(dt, view);
    if (caught) return caughtShot(other, view, caughtTime, openSide);
    if (escaped || arrival > 0.001) return blendShots(blended, follow, arrivedShot(other, view, time, camera.aspect), smoothstep(0, 1, arrival));
    if (input.lookBack && !title) return lookBackShot(other, view);
    if (orbit < 0.001) return follow;
    return blendShots(blended, follow, titleShot(other, view, time, camera.aspect), orbit);
  };

  /** Portrait screens are narrow, so the camera steps back and widens. */
  const fitPortrait = (shot, view) => {
    const portrait = clamp(1 - camera.aspect, 0, 1);
    shot.eye.s += (shot.eye.s - view.s) * portrait * PORTRAIT.distance;
    shot.fov += portrait * PORTRAIT.fov;
  };

  const keepInside = (dt, { eye }, view) => {
    const corridor = zoneAt(eye.s) === 'tunnel' ? CHASE_CAMERA.tunnel : CHASE_CAMERA.street;
    const reach = Math.abs(eye.x) > corridor.halfWidth ? corridor.halfWidth / Math.abs(eye.x) : 1;
    const pull = wall.update(reach, dt);
    eye.s = lerp(view.s, eye.s, pull);
    eye.x = clamp(eye.x * pull, -corridor.halfWidth, corridor.halfWidth);
    eye.y = Math.min(eye.y, corridor.ceiling);
  };

  const apply = ({ eye, look, fov, roll, aside }, offset) => {
    track.toWorld(eye.s, eye.x, eye.y, position);
    track.toWorld(look.s, look.x, look.y, target);
    camera.position.set(position.x, position.y, position.z);
    camera.lookAt(target.x, target.y, target.z);
    camera.rotateY(aside);
    camera.translateX(offset.x);
    camera.translateY(offset.y);
    camera.rotateX(offset.pitch);
    camera.rotateZ(offset.roll - roll * RADIANS);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  };

  return {
    update(dt, view, run, input) {
      time += dt;
      carX = view.x;
      const shot = chooseShot(dt, view, run, input);
      fitPortrait(shot, view);
      keepInside(dt, shot, view);
      const pace = smoothstep(15, CAR.boostSpeed, view.speed) * (view.y > 0.05 ? 0.3 : 1) * (1 - orbit);
      apply(shot, shake.update(dt, pace));
    },
  };
}
