import * as THREE from 'three';
import { CAR } from '../config.js';
import { clamp, damp } from '../core/math.js';
import { createCarModel } from './carModel.js';
import { createEmitters } from './emitters.js';
import { createCarLighting } from './lighting.js';
import { WHEELS } from './wheels.js';

const MAX_VISUAL_SPIN = 38;
const REFLECTION_LAYER = 1;

export function createVehicle(ctx) {
  const model = createCarModel();
  const lighting = createCarLighting();
  const object = new THREE.Group();
  object.add(model.body, model.wheels.object, lighting.object);
  for (const part of [model.body, model.wheels.object]) {
    part.traverse((child) => child.layers.enable(REFLECTION_LAYER));
  }
  ctx.scene.add(object);

  const emit = createEmitters(ctx, object);
  let spin = 0;
  let previousSpeed = 0;
  let acceleration = 0;

  const poseBody = (dt, player) => {
    if (dt > 0) {
      acceleration = damp(acceleration, clamp((player.speed - previousSpeed) / dt, -40, 30), 7, dt);
    }
    previousSpeed = player.speed;
    const pace = clamp(player.speed / 40, 0, 1);
    const airPitch = player.grounded ? 0 : clamp(player.verticalSpeed * 0.012, -0.08, 0.1);
    model.body.position.y = player.y - player.compression * 0.075;
    model.body.rotation.set(
      clamp(acceleration * 0.0009, -0.035, 0.022) + airPitch,
      0,
      (player.steer * 0.028 + player.lateralSpeed * 0.0015) * pace,
    );
  };

  const poseWheels = (dt, player) => {
    spin = (spin - Math.min(MAX_VISUAL_SPIN, player.speed / CAR.wheelRadius) * dt) % (Math.PI * 2);
    const steerAngle = player.drifting ? -player.yaw * 0.9 : -player.steer * 0.22;
    const droop = player.grounded ? 0 : 0.07;
    for (let i = 0; i < WHEELS.length; i++) {
      model.wheels.pose(i, CAR.wheelRadius + player.y - droop, steerAngle, spin);
    }
    model.wheels.commit();
  };

  const poseWing = (dt, player) => {
    const raised = clamp((player.speed - 45) / 30, 0, 1) * 0.055 + player.brake * 0.05;
    model.wing.position.y = damp(model.wing.position.y, raised, 6, dt);
  };

  const update = (dt, player, atmosphere) => {
    ctx.track.toWorld(player.s, player.x, 0, object.position);
    object.rotation.y = ctx.track.yaw(player.s) + player.yaw;
    poseBody(dt, player);
    poseWheels(dt, player);
    poseWing(dt, player);
    model.setBraking(player.brake);
    lighting.update(player, atmosphere);
    emit(dt, player, atmosphere);
  };

  return { object, update };
}
