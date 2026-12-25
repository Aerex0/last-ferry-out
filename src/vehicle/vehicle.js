import * as THREE from 'three';
import { HANDLING } from '../config.js';
import { clamp, damp } from '../core/math.js';
import { createBodyBounce } from './bodyBounce.js';
import { createCarModel } from './carModel.js';
import { createDamage } from './damage.js';
import { createEmitters } from './emitters.js';
import { createExhaustFlames } from './exhaustFlames.js';
import { createCarLighting } from './lighting.js';
import { WHEELS } from './wheels.js';

const { visualTravel: VISUAL_TRAVEL, visualLean: VISUAL_LEAN } = HANDLING.suspension;
const MAX_VISUAL_SPIN = 38;
const LOWEST_BODY = -0.09;
const REFLECTION_LAYER = 1;
const WING = { from: 35, range: 25, travel: 0.055, airbrake: 0.05 };
const BOUNCE_LEAN = 0.32;

/** The visible car, posed from the player's chassis transform and wheel states. */
export function createVehicle(ctx) {
  const model = createCarModel();
  const lighting = createCarLighting(ctx);
  const object = new THREE.Group();
  object.add(model.body, model.wheels.object, lighting.object);
  for (const part of [model.body, model.wheels.object]) {
    part.traverse((child) => child.layers.enable(REFLECTION_LAYER));
  }
  ctx.scene.add(object);

  const emit = createEmitters(ctx, object);
  const flames = createExhaustFlames();
  model.body.add(flames.object);
  const damage = createDamage(ctx, model);
  const orientation = new THREE.Quaternion();
  const attitude = new THREE.Euler(0, 0, 0, 'YXZ');
  const spins = WHEELS.map(() => 0);
  const bounce = createBodyBounce(ctx.events);

  const poseBody = (view) => {
    const { x, y, z, w } = view.orientation;
    attitude.setFromQuaternion(orientation.set(x, y, z, w));
    object.position.set(view.position.x, 0, view.position.z);
    object.rotation.y = attitude.y;

    const suspension = (view.position.y - view.y) * VISUAL_TRAVEL;
    model.body.position.y = view.y + Math.max(LOWEST_BODY, suspension) + bounce.height;
    model.body.rotation.set(attitude.x * VISUAL_LEAN, 0, attitude.z * VISUAL_LEAN + bounce.height * bounce.side * BOUNCE_LEAN);
  };

  const poseWheels = (dt, view) => {
    for (let i = 0; i < WHEELS.length; i++) {
      const { height, steer, spin } = view.wheels[i];
      spins[i] = (spins[i] - clamp(spin, -MAX_VISUAL_SPIN, MAX_VISUAL_SPIN) * dt) % (Math.PI * 2);
      model.wheels.pose(i, height, steer, spins[i]);
    }
    model.wheels.commit();
  };

  const poseWing = (dt, view) => {
    const raised = clamp((view.speed - WING.from) / WING.range, 0, 1) * WING.travel + view.brake * WING.airbrake;
    model.wing.position.y = damp(model.wing.position.y, raised, 6, dt);
  };

  const update = (dt, view, atmosphere) => {
    bounce.update(dt);
    poseBody(view);
    poseWheels(dt, view);
    poseWing(dt, view);
    model.setBraking(view.brake);
    emit(dt, view, atmosphere);
    flames.update(dt, view);
    damage.update(dt, view);
    lighting.update(view, atmosphere, model.headlights);
  };

  return { object, update };
}
