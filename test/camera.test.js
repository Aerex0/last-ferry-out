import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { createChaseCamera } from '../src/camera/chaseCamera.js';
import { createSpring } from '../src/camera/spring.js';
import { CHASE_CAMERA } from '../src/config.js';
import { createEvents } from '../src/core/events.js';
import { LEGS } from '../src/world/route.js';

const DT = 1 / 60;
const straight = { toWorld: (s, x, y, target) => Object.assign(target, { x, y, z: -s }) };
const input = { lookBack: false };

const drive = (overrides = {}, seconds = 3) => {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9);
  const chase = createChaseCamera({ camera, track: straight, events: createEvents() });
  const view = { s: 100, x: 0, y: 0, yaw: 0, speed: 72, boosting: false, ...overrides };
  const run = { phase: 'running', outcome: null };
  const step = (time) => {
    for (let t = 0; t < time; t += DT) {
      view.s += view.speed * DT;
      chase.update(DT, view, run, input);
    }
  };
  step(seconds);
  return { camera, view, run, step, behind: () => camera.position.z + view.s };
};

test('a spring settles on its target without overshooting', () => {
  const spring = createSpring(9);
  let highest = 0;
  for (let i = 0; i < 120; i++) highest = Math.max(highest, spring.update(1, DT));
  assert.ok(highest <= 1 && spring.value > 0.999);
});

test('the camera keeps up at full speed and pulls back no further than 8 m', () => {
  const { camera, behind } = drive();
  assert.ok(behind() > 7.5 && behind() < 8.1, `${behind()}`);
  assert.ok(Math.abs(camera.position.y - CHASE_CAMERA.height) < 0.1);
});

test('the field of view widens with speed', () => {
  assert.ok(Math.abs(drive({ speed: 0 }).camera.fov - CHASE_CAMERA.fov[0]) < 0.5);
  assert.ok(Math.abs(drive({ speed: 72 }).camera.fov - CHASE_CAMERA.fov[1]) < 0.5);
  assert.ok(drive({ speed: 72, boosting: true }).camera.fov > CHASE_CAMERA.fov[1] + 3);
});

test('the camera stays inside the tunnel walls and roof', () => {
  const { camera } = drive({ s: LEGS[0].length + 50, x: 12, y: 5, speed: 30 }, 2);
  assert.ok(Math.abs(camera.position.x) <= CHASE_CAMERA.tunnel.halfWidth + 0.05);
  assert.ok(camera.position.y <= CHASE_CAMERA.tunnel.ceiling + 0.05);
});

test('being caught cuts to a shot ahead of the car', () => {
  const state = drive();
  state.run.phase = 'over';
  state.run.outcome = 'caught';
  state.step(DT);
  assert.ok(state.behind() < -10);
});
