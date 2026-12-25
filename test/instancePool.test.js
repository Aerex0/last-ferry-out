import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { createInstancePool } from '../src/world/instancePool.js';

const MATERIAL = new THREE.MeshBasicMaterial();
const shape = () => new THREE.BoxGeometry();
const BORDERS = { start: 0, near: 3, end: 5 };
const SLOTS = [4, 0, 1, 2, 3];
/** Copies stand 25 m apart, one for each slot. */
const SPACING = 25;
const FOCUS = { x: 0, z: 0, share: 1 };

function fill(options) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const pool = createInstancePool(scene, camera);
  pool.define('prop', { material: MATERIAL, perChunk: 2, castShadow: true, reflected: true, ...options });
  for (const slot of SLOTS) pool.add('prop', slot, new THREE.Matrix4().makeTranslation(slot * SPACING, 0, 0));
  const shownTo = (viewer) => scene.children.map((mesh) => {
    mesh.onBeforeRender(null, null, viewer);
    return mesh.visible ? mesh.count : 0;
  });
  return { pool, scene, camera, shownTo };
}

test('a scanned prop is empty until its shapes come, then every copy shows in one level of detail', () => {
  const { pool, camera, shownTo } = fill({ scan: [['any']] });
  pool.compose(SLOTS, BORDERS, FOCUS);
  assert.deepEqual(shownTo(camera), [0, 0, 0]);
  pool.reshape('prop', [shape(), shape(), shape()]);
  pool.compose(SLOTS, BORDERS, FOCUS);
  assert.deepEqual(shownTo(camera), [2, 2, 1]);
});

test('copies change their level as the focus moves on, a few kinds in every frame', () => {
  const { pool, camera, shownTo } = fill({ scan: [['any']] });
  pool.reshape('prop', [shape(), shape(), shape()]);
  pool.compose(SLOTS, BORDERS, FOCUS);
  pool.refine({ ...FOCUS, x: 4 * SPACING });
  assert.deepEqual(shownTo(camera), [2, 2, 1]);
  pool.refine({ ...FOCUS, x: 400 });
  assert.deepEqual(shownTo(camera), [0, 0, 5]);
  assert.equal(shownTo(null)[2], SLOTS.length);
});

test('a kind that is only drawn nearby has no copies beyond, however close the focus is', () => {
  const { pool, camera, shownTo } = fill({ scan: [['any']], nearOnly: true });
  pool.reshape('prop', [shape(), shape()]);
  pool.compose(SLOTS, BORDERS, FOCUS);
  assert.deepEqual(shownTo(camera), [2, 1]);
});

test('shadows and reflections take the simplest shape for all copies', () => {
  const { pool, scene, shownTo } = fill({ scan: [['any']] });
  pool.reshape('prop', [shape(), shape(), shape()]);
  pool.compose(SLOTS, BORDERS, FOCUS);
  assert.deepEqual(scene.children.map(({ castShadow }) => castShadow), [false, false, true]);
  assert.equal(shownTo(null)[2], SLOTS.length);
});

test('nearOnly props leave out the far chunks', () => {
  const { pool, camera, shownTo } = fill({ geometry: shape(), nearOnly: true });
  pool.compose(SLOTS, BORDERS, FOCUS);
  assert.deepEqual(shownTo(camera), [3]);
});

test('a prop that is moved shows there at once in every shape that is drawn, and is as it was once its chunk is built anew', () => {
  const { pool, scene } = fill({ scan: [['any']] });
  pool.reshape('prop', [shape(), shape(), shape()]);
  pool.compose(SLOTS, BORDERS, FOCUS);
  const slot = SLOTS[0];
  const heights = () => scene.children.flatMap((mesh) => Array.from({ length: mesh.count }, (_, i) => mesh.instanceMatrix.array.slice(i * 16 + 12, i * 16 + 14)))
    .filter(([x]) => x === slot * SPACING).map(([, y]) => y);
  const sunk = pool.read('prop', slot, 0, new THREE.Matrix4()).premultiply(new THREE.Matrix4().makeTranslation(0, -2, 0));
  assert.deepEqual([...new Set(heights())], [0]);
  pool.move('prop', slot, 0, sunk);
  assert.deepEqual([...new Set(heights())], [-2]);
  assert.ok(pool.read('prop', slot, 0, new THREE.Matrix4()).equals(sunk));
  pool.clearSlot(slot);
  pool.add('prop', slot, new THREE.Matrix4().makeTranslation(slot * SPACING, 0, 0));
  pool.compose(SLOTS, BORDERS, FOCUS);
  assert.deepEqual([...new Set(heights())], [0]);
});
