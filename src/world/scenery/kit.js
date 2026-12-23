import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { box, merge, paint } from '../geometry.js';
import { fracturedStone } from '../organic.js';
import * as shapes from './kitGeometry.js';

const PROP = { aPower: 1 };
const BILLBOARD = { aInfo: 4 };
const SMOKE_PUFFS = 6;
const colour = new THREE.Color();

const stone = (seed, points) => paint(fracturedStone(createRandom(seed), [2, 1.5, 2], points), '#ffffff');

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
  const rubble = { material: materials.rubble, receiveShadow: true };
  const mounds = {};
  for (const [name, seed] of [['moundA', 3], ['moundB', 8]]) {
    mounds[name] = prop(shapes.debrisMound(seed, 56), 12, { ...rubble, nearOnly: true });
    mounds[`${name}Far`] = prop(shapes.debrisMound(seed, 16), 12, { ...rubble, castShadow: true, coarse: true });
  }
  return {
    heap: prop(shapes.debrisMound(5, 22), 14, { ...rubble, castShadow: true }),
    lamp: prop(shapes.streetLamp(), 6, { castShadow: true }),
    trafficLight: prop(shapes.trafficLight(), 2, { reflected: true }),
    block: prop(merge([box(1, 1, 1, 0, 0.5, 0, '#ffffff')]), 24, { receiveShadow: true }),
    rubble: prop(stone(3, 10), 50, { ...rubble, nearOnly: true }),
    ...mounds,
    contact: {
      geometry: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      material: materials.contact,
      perChunk: 40,
      nearOnly: true,
      renderOrder: 1,
    },
    litter: prop(shapes.litter(), 3, { ...rubble, nearOnly: true }),
    boulder: prop(stone(11, 26), 14, { ...rubble, castShadow: true }),
    strip: prop(merge([box(1, 1, 1, 0, 0.5, 0, '#ffffff', 1)]), 20, { reflected: true }),
    smoke: billboard(materials.smoke, 18, { renderOrder: 3 }),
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

/** Heaps of fallen masonry against the building line, and grit across the road. */
export function addDebrisField(chunk, x, count, hex) {
  const { random } = chunk;
  for (let i = 0; i < count; i++) {
    const side = random() < 0.5 ? -1 : 1;
    addMound(chunk, chunk.from + random() * chunk.length, side * (x + random() * 1.6), 0.7 + random() * 0.6, hex);
  }
  chunk.add('litter', { s: chunk.from + chunk.length * random(), x: (random() - 0.5) * 3, yaw: random() * 0.6 }, colour.set('#ffffff'), [1]);
}

/** Large simple pile for ground nobody drives close to. */
export function addHeap(chunk, s, x, size, hex) {
  const { random } = chunk;
  colour.set(hex).multiplyScalar(0.75 + random() * 0.4);
  chunk.add('heap', { s, x, yaw: random() * 6, sx: size, sy: size * (0.8 + random() * 0.5), sz: size }, colour, [1]);
}

export function addMound(chunk, s, x, size, hex) {
  const { random } = chunk;
  const kind = random() < 0.5 ? 'moundA' : 'moundB';
  colour.set(hex).multiplyScalar(0.8 + random() * 0.4);
  const place = { s, x, yaw: (random() - 0.5) * 0.5 + (random() < 0.5 ? Math.PI : 0), sx: size, sy: size * (0.8 + random() * 0.5), sz: size };
  chunk.add(kind, place, colour, [1]);
  chunk.add(`${kind}Far`, place, colour, [1]);
  addContact(chunk, s, x, 3.6 * size, 4.8 * size);
}
