import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createScreenView } from '../src/post/screenView.js';

const SUN_AHEAD = { sunAzimuth: 0, sunElevation: 0.1 };
const PLAYER = { s: 6, x: 0, y: 0 };
const near = (actual, expected, margin = 1e-6) => assert.ok(Math.abs(actual - expected) < margin, `${actual} is not ${expected}`);

/** A straight road that runs along -z, with the camera 1.5 m above its start. */
function bench() {
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.3, 900);
  const track = { toWorld: (s, x, y, target) => target.set(x, y, -s) };
  const view = createScreenView({ camera, track });
  const look = (x, y, z, { atmosphere = SUN_AHEAD, player = PLAYER } = {}) => {
    camera.position.set(x, y, z);
    camera.updateMatrixWorld();
    view.update(player, atmosphere);
    return view;
  };
  look(0, 1.5, 0);
  return { camera, view, look };
}

test('driving straight ahead streaks away from the centre', () => {
  const { heading } = bench().look(0, 1.5, -1);
  near(heading.x, 0);
  near(heading.y, 0);
  near(heading.z, 1);
});

test('looking back turns the streaks round, and moving sideways slants them', () => {
  const { camera, view, look } = bench();
  camera.rotation.y = Math.PI;
  look(0, 1.5, -1);
  near(view.heading.z, -1);
  camera.rotation.y = 0;
  look(1, 1.5, -2);
  assert.ok(view.heading.x > 0 && view.heading.z > 0);
});

test('standing still or jumping to another place keeps the last heading', () => {
  const { view, look } = bench();
  look(0, 1.5, -1);
  look(0, 1.5, -1);
  look(300, 1.5, -900);
  near(view.heading.z, 1);
  near(view.heading.x, 0);
});

test('the horizon follows the tilt of the camera', () => {
  const { camera, view, look } = bench();
  near(view.horizon, 0.5);
  camera.rotation.x = -0.2;
  assert.ok(look(0, 1.5, 0).horizon > 0.7);
});

test('the car shrinks with distance and sits below the horizon', () => {
  const { look } = bench();
  const close = look(0, 1.5, 0).car.clone();
  const far = look(0, 1.5, 0, { player: { ...PLAYER, s: 12 } }).car.clone();
  near(close.x, 0.5);
  assert.ok(close.y < far.y && far.y < 0.5);
  near(close.z / far.z, 2, 0.01);
});

test('the sun counts only while it is in the picture', () => {
  const { look } = bench();
  assert.equal(look(0, 1.5, 0).sunInView, 1);
  assert.equal(look(0, 1.5, 0, { atmosphere: { sunAzimuth: Math.PI, sunElevation: 0.1 } }).sunInView, 0);
  assert.equal(look(0, 1.5, 0, { atmosphere: { sunAzimuth: 1.3, sunElevation: 0.1 } }).sunInView, 0);
});
