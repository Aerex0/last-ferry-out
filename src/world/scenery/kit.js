import * as THREE from 'three';
import * as shapes from './kitGeometry.js';
import { RUBBLE_SHAPES } from './scannedShapes.js';

const PROP = { aPower: 1 };
const BILLBOARD = { aInfo: 4 };
const SMOKE_PUFFS = 6;
const colour = new THREE.Color();

/** A prop made of scanned models, with the options of any other kind. */
export const scanned = (models, scan, perChunk, options = {}) => ({ scan, perChunk, material: models.materialFor(scan[0][0]), receiveShadow: true, ...options });

/** Kinds shared by several zones. */
export function kitKinds({ materials, models }) {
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
    moundA: scanned(models, RUBBLE_SHAPES.moundA, 12, { castShadow: true }),
    moundB: scanned(models, RUBBLE_SHAPES.moundB, 12, { castShadow: true }),
    heap: scanned(models, RUBBLE_SHAPES.heap, 18, { castShadow: true }),
    pile: scanned(models, RUBBLE_SHAPES.pile, 10, { castShadow: true }),
    chunks: scanned(models, RUBBLE_SHAPES.chunks, 16, { nearOnly: true }),
    slab: scanned(models, RUBBLE_SHAPES.slab, 16, { castShadow: true }),
    litter: scanned(models, RUBBLE_SHAPES.litter, 3, { nearOnly: true }),
    rods: prop(shapes.bentRods(), 14, { nearOnly: true }),
    lamp: prop(shapes.streetLamp(), 6, { castShadow: true, reflected: true }),
    trafficLight: prop(shapes.trafficLight(), 2, { reflected: true }),
    contact: {
      geometry: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      material: materials.contact,
      perChunk: 40,
      nearOnly: true,
      renderOrder: 1,
    },
    smoke: billboard(materials.smoke, 28, { renderOrder: 3 }),
    flame: billboard(materials.flame, 8, { renderOrder: 4, reflected: true }),
    glow: billboard(materials.glow, 30, { renderOrder: 5, reflected: true }),
  };
}

export function addContact(chunk, s, x, halfWidth, halfLength, yaw = 0) {
  chunk.add('contact', { s, x, y: Math.abs(x) > 7.6 ? 0.155 : 0.012, yaw, sx: halfWidth, sz: halfLength });
}

export function addGlow(chunk, place, size, hex, strength, flicker = 0, facadeS = 0) {
  chunk.add('glow', { ...place, sx: size, sy: size }, colour.set(hex), [strength, flicker, 0, facadeS]);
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

/** `facadeS` is the route position of the building the fire burns on, if any. */
export function addFire(chunk, place, size, facadeS = 0) {
  const seed = chunk.random() * 6 + 0.5;
  chunk.add('flame', { ...place, y: place.y + size * 0.8, sx: size, sy: size * 1.3 }, colour.setRGB(1, 1, 1), [
    seed,
    0,
    0,
    facadeS,
  ]);
  addGlow(chunk, { ...place, y: place.y + size }, size * 3.4, '#ff7a24', 0.3, seed, facadeS);
  chunk.fire(place, size);
}

/** A knee-high pile with loose pieces around it; `radius` in metres. */
export function addRubblePile(chunk, s, x, radius, hex) {
  const { random } = chunk;
  colour.set(hex).multiplyScalar(0.85 + random() * 0.3);
  const size = radius * 0.62;
  chunk.add('pile', { s, x, yaw: random() * 6, sx: size, sy: size * (0.8 + random() * 0.4), sz: size }, colour);
  chunk.add('chunks', { s: s + (random() - 0.5) * radius * 3, x: x + Math.sign(x) * 0.3, yaw: (random() - 0.5) * 0.5 }, colour);
}

/** Heaps of fallen masonry against the building line, and grit across the road. */
export function addDebrisField(chunk, x, count, hex) {
  const { random } = chunk;
  for (let i = 0; i < count; i++) {
    const side = random() < 0.5 ? -1 : 1;
    addMound(chunk, chunk.from + random() * chunk.length, side * (x + random() * 1.6), 0.7 + random() * 0.6, hex);
  }
  chunk.add('litter', { s: chunk.from + chunk.length * random(), x: (random() - 0.5) * 3, yaw: (random() - 0.5) * 0.1 });
}

/** Large simple pile for ground nobody drives close to. */
export function addHeap(chunk, s, x, size, hex) {
  const { random } = chunk;
  colour.set(hex).multiplyScalar(0.75 + random() * 0.4);
  chunk.add('heap', { s, x, yaw: random() * 6, sx: size, sy: size * (0.8 + random() * 0.5), sz: size }, colour);
}

export function addMound(chunk, s, x, size, hex) {
  const { random } = chunk;
  const kind = random() < 0.5 ? 'moundA' : 'moundB';
  colour.set(hex).multiplyScalar(0.8 + random() * 0.4);
  const place = { s, x, yaw: (random() - 0.5) * 0.5 + (random() < 0.5 ? Math.PI : 0), sx: size, sy: size * (0.8 + random() * 0.5), sz: size };
  chunk.add(kind, place, colour);
  chunk.add('rods', { ...place, y: 0.2 * size }, undefined, [1]);
  addContact(chunk, s, x, 3.6 * size, 4.8 * size);
}
