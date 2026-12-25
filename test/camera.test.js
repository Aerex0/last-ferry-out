import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { createChaseCamera } from '../src/camera/chaseCamera.js';
import { createSpring } from '../src/camera/spring.js';
import { CAR, CHASE_CAMERA } from '../src/config.js';
import { createEvents } from '../src/core/events.js';
import { LEGS } from '../src/world/route.js';

const DT = 1 / 60;
const straight = { toWorld: (s, x, y, target) => Object.assign(target, { x, y, z: -s }), yaw: () => 0 };
const MARKS = {
  bumperLeft: [-CAR.width / 2, 0.1, CAR.length / 2],
  bumperRight: [CAR.width / 2, 0.1, CAR.length / 2],
  roof: [0, CAR.height, 0],
  nose: [0, 0.4, -CAR.length / 2],
};

const setup = (overrides = {}, phase = 'running') => {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9);
  const events = createEvents();
  const chase = createChaseCamera({ camera, track: straight, events });
  const view = { s: 100, x: 0, y: 0, yaw: 0, speed: CAR.cruiseSpeed, lateralSpeed: 0, boosting: false, ...overrides };
  const run = { phase, outcome: null };
  const input = { lookBack: false };
  const step = (seconds, each) => {
    for (let i = 1; i <= Math.round(seconds / DT); i++) {
      each?.(view, i * DT);
      view.s += view.speed * DT;
      view.x += view.lateralSpeed * DT;
      chase.update(DT, view, run, input);
    }
  };
  const onScreen = ([x, y, z]) => {
    camera.updateMatrixWorld();
    return new THREE.Vector3(view.x + x, view.y + y, z - view.s).project(camera);
  };
  return { camera, events, view, run, input, step, onScreen, behind: () => camera.position.z + view.s };
};

const drive = (overrides, seconds = 3) => {
  const state = setup(overrides);
  state.step(seconds);
  return state;
};

const roll = ({ quaternion }) => Math.abs(new THREE.Euler().setFromQuaternion(quaternion, 'YXZ').z) * (180 / Math.PI);

test('a spring settles on its target without overshooting', () => {
  const spring = createSpring(9);
  let highest = 0;
  for (let i = 0; i < 120; i++) highest = Math.max(highest, spring.update(1, DT));
  assert.ok(highest <= 1 && spring.value > 0.999);
});

test('the camera rides low and close, with the whole car in view and the horizon below the middle', () => {
  const state = drive();
  assert.ok(state.behind() > 5.6 && state.behind() < 6.8, `${state.behind()}`);
  assert.ok(Math.abs(state.camera.position.y - CHASE_CAMERA.height) < 0.05);
  for (const [name, mark] of Object.entries(MARKS)) {
    const { x, y } = state.onScreen(mark);
    assert.ok(Math.abs(x) < 0.6 && Math.abs(y) < 0.95, `${name} at ${x} ${y}`);
  }
  const horizon = state.onScreen([0, state.camera.position.y, -100000]).y;
  assert.ok(horizon < 0 && horizon > -0.3, `${horizon}`);
});

test('the car runs away under power and comes closer under braking', () => {
  const state = drive();
  const cruising = state.behind();
  state.step(0.6, (view) => (view.speed += 10 * DT));
  const pulling = state.behind();
  state.step(2);
  state.step(0.6, (view) => (view.speed -= 25 * DT));
  assert.ok(pulling > cruising + 0.2, `${pulling} ${cruising}`);
  assert.ok(state.behind() < cruising - 0.2, `${state.behind()} ${cruising}`);
});

test('the camera follows a swerve late, tilts a little and settles behind the car', () => {
  const state = drive();
  let left = 0;
  let tilt = 0;
  state.step(0.6, (view, time) => {
    view.lateralSpeed = 12 * Math.sin((time / 0.6) * Math.PI) ** 2;
    left = Math.max(left, view.x - state.camera.position.x);
    tilt = Math.max(tilt, roll(state.camera));
  });
  state.view.lateralSpeed = 0;
  assert.ok(left > 0.6 && left < 2, `${left}`);
  assert.ok(tilt > 0.2 && tilt < 2, `${tilt}`);
  state.step(1.5);
  assert.ok(Math.abs(state.view.x - state.camera.position.x) < 0.05);
  assert.ok(roll(state.camera) < 0.15);
});

test('speed widens the lens only slightly', () => {
  assert.ok(Math.abs(drive({ speed: 0 }).camera.fov - CHASE_CAMERA.fov[0]) < 0.5);
  const { fov } = drive({ speed: CAR.boostSpeed, boosting: true }).camera;
  assert.ok(fov > CHASE_CAMERA.fov[1] + 2 && fov < 60, `${fov}`);
});

test('the road is felt as a fine buzz, a landing as a short jolt', () => {
  const state = drive();
  const shaken = (seconds) => {
    let most = 0;
    state.step(seconds, () => (most = Math.max(most, Math.abs(state.camera.position.y - CHASE_CAMERA.height))));
    return most;
  };
  const buzz = shaken(2);
  assert.ok(buzz > 0.001 && buzz < 0.012, `${buzz}`);
  state.events.emit('land', { force: 5 });
  const jolt = shaken(0.3);
  assert.ok(jolt > 0.015 && jolt < 0.08, `${jolt}`);
  state.step(0.5);
  assert.ok(shaken(0.5) < 0.012);
});

test('the camera stays inside the tunnel walls and roof', () => {
  const { camera } = drive({ s: LEGS[0].length + 50, x: 12, y: 5, speed: 30 }, 2);
  assert.ok(Math.abs(camera.position.x) <= CHASE_CAMERA.tunnel.halfWidth + 0.05);
  assert.ok(camera.position.y <= CHASE_CAMERA.tunnel.ceiling + 0.05);
});

test('the title keeps the car in the frame, right of the text', () => {
  const state = setup({ s: 0, x: -1.8, speed: 0 }, 'title');
  for (let time = 0; time < 60; time += 0.5) {
    state.step(0.5);
    for (const [name, mark] of Object.entries(MARKS)) {
      const { x, y } = state.onScreen(mark);
      assert.ok(x > -0.1 && x < 0.96 && Math.abs(y) < 0.8, `${name} at ${x} ${y} after ${time} s`);
    }
  }
});

test('looking back shows the front of the car from ahead', () => {
  const state = drive();
  state.input.lookBack = true;
  state.step(DT);
  assert.ok(state.behind() < -5);
  const { x, y, z } = state.onScreen(MARKS.nose);
  assert.ok(Math.abs(x) < 0.2 && Math.abs(y) < 0.9 && z < 1, `${x} ${y} ${z}`);
});

test('being caught cuts to a shot ahead of the car', () => {
  const state = drive();
  state.run.phase = 'over';
  state.run.outcome = 'caught';
  state.step(DT);
  assert.ok(state.behind() < -10);
});

test('after an escape the camera swings round smoothly to show the car on the left and the ferry beyond it', () => {
  const state = drive({ x: 5.4 });
  state.run.phase = 'over';
  state.run.outcome = 'escaped';
  const besideCar = ({ s }) => state.camera.position.clone().add(new THREE.Vector3(0, 0, s));
  let last = besideCar(state.view);
  let fastest = 0;
  state.step(5, (view) => {
    const place = besideCar(view);
    fastest = Math.max(fastest, place.distanceTo(last) / DT);
    last = place;
    view.x += (-1.8 - view.x) * 2 * DT;
    view.speed = Math.max(0, view.speed - 17 * DT);
  });
  assert.ok(fastest < 9, `the camera glides at ${fastest} m/s`);
  for (const [name, mark] of Object.entries(MARKS)) {
    const { x, y } = state.onScreen(mark);
    assert.ok(x > -0.9 && x < 0.25 && Math.abs(y) < 0.9, `${name} at ${x} ${y}`);
  }
  const ferry = state.onScreen([-32, 6, -60]);
  assert.ok(Math.abs(ferry.x) < 0.9 && Math.abs(ferry.y) < 0.9 && ferry.z < 1, `${ferry.x} ${ferry.y}`);
});

test('a landing never drops the bumper out of the frame', () => {
  const state = drive();
  let lowest = 0;
  state.step(1.3, (view, time) => {
    view.y = Math.max(0, 5.5 * time - 4.905 * time * time);
    if (time > 0.6) lowest = Math.min(lowest, state.onScreen(MARKS.bumperLeft).y);
  });
  assert.ok(lowest > -1, `${lowest}`);
});
