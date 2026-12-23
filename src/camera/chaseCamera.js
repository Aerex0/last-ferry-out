import * as THREE from 'three';
import { CAR } from '../config.js';
import { clamp, damp, lerp, smoothstep } from '../core/math.js';

const CHASE = { distance: 6.3, height: 2.1, lookAhead: 10, lookHeight: 0.85 };
const LOOK_BACK = { distance: 5.6, height: 2, lookBehind: 24 };
const ORBIT = { distance: 5.4, height: 0.95, lookHeight: 0.55, fov: 44 };
const BASE_FOV = 62;

export function createChaseCamera({ camera, track, events }) {
  const carPosition = new THREE.Vector3();
  const target = new THREE.Vector3();
  let x = 0;
  let yaw = 0;
  let fov = BASE_FOV;
  let boostKick = 0;
  let trauma = 0;
  let time = 0;
  let orbit = 1;

  const shake = (amount) => {
    trauma = Math.min(1, trauma + amount);
  };
  events.on('impact', ({ heavy }) => shake(heavy ? 0.85 : 0.4));
  events.on('land', ({ force }) => shake(clamp(force / 22, 0, 0.6)));
  events.on('debrisLand', ({ size = 1, distance }) => {
    shake(clamp(1 - distance / 50, 0, 1) * clamp(size * 0.2, 0.08, 0.45));
  });

  /** angle 0 is straight behind the car, positive swings to the right. */
  const placeAround = (angle, distance, height) => {
    camera.position.set(
      carPosition.x + Math.sin(yaw + angle) * distance,
      height,
      carPosition.z + Math.cos(yaw + angle) * distance,
    );
  };
  const aim = (ahead, height) => {
    target.set(carPosition.x - Math.sin(yaw) * ahead, height, carPosition.z - Math.cos(yaw) * ahead);
  };

  const follow = (dt, player, running) => {
    const heading = track.yaw(player.s) + player.yaw * 0.18;
    x = running ? damp(x, player.x, 11, dt) : player.x;
    yaw = running ? damp(yaw, heading, 7, dt) : heading;
    track.toWorld(player.s, lerp(x, player.x, orbit), 0, carPosition);
  };

  const chaseView = (player) => {
    const orbitAngle = 0.62 + 0.3 * Math.sin(time * 0.17);
    const pace = smoothstep(25, CAR.cruiseSpeed, player.speed);
    placeAround(
      orbit * orbitAngle,
      lerp(CHASE.distance - pace * 0.7 - boostKick * 0.35, ORBIT.distance, orbit),
      lerp(CHASE.height + player.y * 0.6, ORBIT.height, orbit),
    );
    aim(lerp(CHASE.lookAhead, 0, orbit), lerp(CHASE.lookHeight + player.y * 0.5, ORBIT.lookHeight, orbit));
  };

  const applyShake = (player) => {
    const amount = trauma * trauma * 0.45;
    const vibration = smoothstep(55, CAR.boostSpeed, player.speed) * 0.012 * (1 - orbit);
    camera.position.x += amount * Math.sin(time * 47) + vibration * Math.sin(time * 83);
    camera.position.y += amount * Math.sin(time * 61 + 2) + vibration * Math.sin(time * 71 + 1);
    camera.rotateZ(amount * 0.12 * Math.sin(time * 39 + 4));
  };

  const updateFov = (dt, player) => {
    boostKick = damp(boostKick, player.boosting ? 1 : 0, player.boosting ? 9 : 3, dt);
    const speedFov =
      smoothstep(10, CAR.cruiseSpeed, player.speed) * 17 +
      smoothstep(CAR.cruiseSpeed, CAR.boostSpeed, player.speed) * 5;
    fov = lerp(BASE_FOV + speedFov + boostKick * 4, ORBIT.fov, orbit);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  };

  return {
    update(dt, player, run, input) {
      const title = run.phase === 'title';
      time += dt;
      trauma = Math.max(0, trauma - dt * 1.6);
      orbit = damp(orbit, title ? 1 : 0, 2.4, dt);
      follow(dt, player, !title);

      if (input.lookBack && !title) {
        placeAround(Math.PI, LOOK_BACK.distance, LOOK_BACK.height + player.y);
        aim(-LOOK_BACK.lookBehind, 1.4);
      } else {
        chaseView(player);
      }
      camera.lookAt(target);
      applyShake(player);
      updateFov(dt, player);
    },
  };
}
