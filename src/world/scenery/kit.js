import * as THREE from 'three';
import { box, createRubble, unitBox, merge } from '../geometry.js';
import * as shapes from './kitGeometry.js';

const PROP = { aPower: 1 };
const BILLBOARD = { aInfo: 4 };
const SMOKE_PUFFS = 6;
const colour = new THREE.Color();

/** Kinds shared by several zones. */
export function kitKinds({ materials }) {
  const prop = (geometry, perChunk, options = {}) => ({
    geometry,
    perChunk,
    material: materials.prop,
    attributes: PROP,
    ...options,
  });
  const billboard = (material, perChunk, options = {}) => ({
    geometry: new THREE.PlaneGeometry(2, 2),
    perChunk,
    material,
    attributes: BILLBOARD,
    unbounded: true,
    ...options,
  });
  return {
    lamp: prop(shapes.streetLamp(), 6, { castShadow: true }),
    trafficLight: prop(shapes.trafficLight(), 2, { reflected: true }),
    car: prop(shapes.parkedCar(), 6, { castShadow: true, receiveShadow: true }),
    block: prop(merge([box(1, 1, 1, 0, 0.5, 0, '#ffffff')]), 24, { receiveShadow: true }),
    rubble: prop(createRubble(3), 50, { receiveShadow: true, nearOnly: true }),
    boulder: prop(createRubble(11), 14, { castShadow: true, receiveShadow: true }),
    strip: prop(merge([box(1, 1, 1, 0, 0.5, 0, '#ffffff', 1)]), 20, { reflected: true }),
    slab: {
      geometry: unitBox(),
      perChunk: 4,
      material: materials.facade,
      depthMaterial: materials.facadeDepth,
      attributes: { aFall: 4, aInfo: 4 },
      castShadow: true,
      unbounded: true,
    },
    smoke: billboard(materials.smoke, 18, { renderOrder: 3 }),
    flame: billboard(materials.flame, 8, { renderOrder: 4, reflected: true }),
    glow: billboard(materials.glow, 30, { renderOrder: 5, reflected: true }),
  };
}

export function addGlow(chunk, place, size, hex, strength, flicker = 0) {
  chunk.add('glow', { ...place, sx: size, sy: size }, colour.set(hex), [strength, flicker, 0, 0]);
}

export function addSmoke(chunk, place, size, rise) {
  const seed = chunk.random();
  for (let i = 0; i < SMOKE_PUFFS; i++) {
    chunk.add('smoke', { ...place, sx: size, sy: size }, colour.setRGB(0.045, 0.042, 0.042), [
      i / SMOKE_PUFFS + seed,
      rise,
      chunk.random(),
      0,
    ]);
  }
}

export function addFire(chunk, place, size) {
  const seed = chunk.random() * 6 + 0.5;
  chunk.add('flame', { ...place, y: place.y + size * 0.8, sx: size, sy: size * 1.3 }, colour.setRGB(1, 1, 1), [
    seed,
    0,
    0,
    0,
  ]);
  addGlow(chunk, { ...place, y: place.y + size }, size * 4.5, '#ff6a14', 0.55, seed);
  chunk.fire(place, size);
}

export function addRubblePile(chunk, s, x, radius, hex) {
  const { random } = chunk;
  for (let i = 0; i < 6; i++) {
    const size = radius * (0.2 + random() * 0.45);
    chunk.add(
      i < 2 ? 'boulder' : 'rubble',
      {
        s: s + (random() - 0.5) * radius * 2.5,
        x: x + (random() - 0.5) * radius * 1.2,
        y: size * 0.3,
        yaw: random() * 6,
        roll: random() - 0.5,
        sx: size,
        sy: size,
        sz: size,
      },
      colour.set(hex).multiplyScalar(0.6 + random() * 0.7),
      [1],
    );
  }
}
