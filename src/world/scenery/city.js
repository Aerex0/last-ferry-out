import * as THREE from 'three';
import { createBuilding } from '../buildings/buildingMesh.js';
import { footprintOf, STREET_BUILDINGS, TOWERS } from '../buildings/buildingPlans.js';
import { clearingEnd } from '../landmarks/landmarkPlan.js';
import { SIGN_ROWS } from '../textures.js';
import { addFire, addGlow, addHeap, addMound } from './kit.js';
import { awning } from './propGeometry.js';

const SHOPS_BELOW = 10;
const STREET_PER_CHUNK = 5;
const WIDEST = 24;
const STYLES = ['glass', 'stone', 'ribbon', 'brick'];
const NEON = ['#ff2d78', '#24e0ff', '#ffb428', '#7cff5a', '#ff5030'].map((hex) => new THREE.Color(hex));
const AWNINGS = ['#7a2c24', '#2c5a52', '#8a6a24', '#33465e'].map((hex) => new THREE.Color(hex));
const colour = new THREE.Color();

/** Each street building exists twice: fully modelled for the near chunks, simplified for the rest. */
export function cityKinds({ materials }) {
  const falling = (geometry, material, perChunk, options = {}) => ({
    geometry,
    material,
    perChunk,
    depthMaterial: materials.facadeDepth,
    attributes: { aFall: 4, aInfo: 4 },
    unbounded: true,
    ...options,
  });
  const kinds = {
    sign: falling(new THREE.PlaneGeometry(1, 1), materials.sign, 10, { reflected: true, renderOrder: 2 }),
    awning: falling(awning(), materials.awning, 12, { nearOnly: true, castShadow: true }),
  };
  const distant = { castShadow: true, receiveShadow: true, reflected: true };
  for (const [name, plan] of Object.entries(STREET_BUILDINGS)) {
    kinds[name] = falling(createBuilding(plan, 'near'), materials.facadeNear, STREET_PER_CHUNK, { nearOnly: true, receiveShadow: true });
    kinds[`${name}Far`] = falling(createBuilding(plan, 'far'), materials.facadeFar, STREET_PER_CHUNK, { ...distant, coarse: true });
  }
  for (const [name, plan] of Object.entries(TOWERS)) kinds[name] = falling(createBuilding(plan, 'far'), materials.facadeFar, 4, { castShadow: true, receiveShadow: true });
  return kinds;
}

/** Everything sharing a building's fall record topples together. */
function createFall(chunk, s, side, front, { lean = 0, early = 0 } = {}) {
  const pivot = chunk.point(s, side * front, 0);
  const values = [pivot.x, pivot.z, chunk.yaw(s), side * Math.max(1, s), 0, 0, lean, early];
  return (kind, place, tint, style = 0, seed = 0) => {
    values[4] = style;
    values[5] = seed;
    chunk.add(kind, place, tint, values);
  };
}

const pick = (random, list) => list[Math.floor(random() * list.length)];

function addSigns(chunk, attach, { s, side, front, width, height }, chance) {
  const { random } = chunk;
  if (random() > chance) return;
  const tint = colour.copy(pick(random, NEON)).multiplyScalar(1.9);
  const row = Math.floor(random() * SIGN_ROWS);
  const vertical = random() < 0.4;
  const length = Math.min(width - 2, height * 0.5, 5 + random() * 4);
  const y = 5.4 + random() * 4;
  if (vertical) {
    attach('sign', { s: s - width * 0.4, x: side * (front - 1), y: y + 1, roll: Math.PI / 2, sx: length, sy: 1.2 }, tint, row);
    return;
  }
  attach('sign', { s, x: side * (front - 0.3), y, yaw: -side * Math.PI * 0.5, sx: length, sy: length / 6 }, tint, row);
  addGlow(chunk, { s, x: side * (front - 1), y }, length * 0.45, `#${tint.multiplyScalar(0.3).getHexString()}`, 0.14);
}

function addAwnings(chunk, attach, { s, side, front, width }) {
  const { random } = chunk;
  for (let along = -width / 2 + 2.2; along < width / 2 - 2; along += 5.2) {
    if (random() > 0.45) continue;
    attach('awning', { s: s + along, x: side * (front - 0.1), y: 3.1, yaw: side > 0 ? 0 : Math.PI, roll: side * (random() - 0.5) * 0.2 }, pick(random, AWNINGS));
  }
}

const lookOf = (plan, shops, random, tints) => ({
  style: STYLES.indexOf(plan.style) + (shops ? SHOPS_BELOW : 0),
  seed: Math.floor(random() * 997) / 10,
  tint: pick(random, tints),
});

function placeStreetBuilding(chunk, attach, name, place, look) {
  attach(name, place, look.tint, look.style, look.seed);
  attach(`${name}Far`, place, look.tint, look.style, look.seed);
}

/** Next building that fits in `room` metres of frontage, never the same one twice in a row. */
function chooseBuilding(random, names, room, previous) {
  const fits = names.filter((name) => name !== previous && footprintOf(STREET_BUILDINGS[name]).width <= room);
  return fits.length ? pick(random, fits) : null;
}

/** Where nothing stands, something fell: big heaps over an empty plot. */
function fillLot(chunk, side, from, to, plan) {
  const { random } = chunk;
  for (let s = from + 4; s < to - 2; s += 10) {
    addHeap(chunk, s + random() * 3, side * (plan.front + 2 + random() * 3), 1.3 + random() * 0.5, plan.rubble);
    addHeap(chunk, s + random() * 4, side * (plan.front + 10 + random() * 6), 1.8 + random() * 0.9, plan.rubble);
  }
}

/**
 * Lines one side of the road with buildings.
 * plan: { front, buildings, tints, signs, rubble, early, fires, gap }
 */
export function addBuildingRow(chunk, side, plan) {
  const { random } = chunk;
  let s = chunk.from;
  let name = null;
  for (;;) {
    const skipTo = clearingEnd(s, Math.min(chunk.to, s + WIDEST), side);
    if (skipTo !== null) {
      fillLot(chunk, side, s, Math.min(skipTo, chunk.to), plan);
      s = skipTo;
    }
    name = chooseBuilding(random, plan.buildings, chunk.to - s, name);
    if (!name) {
      fillLot(chunk, side, s, chunk.to, plan);
      return;
    }
    const spec = STREET_BUILDINGS[name];
    const size = footprintOf(spec);
    const front = plan.front + random() * 2;
    const stretch = 0.92 + random() * 0.2;
    const block = { s: s + size.width / 2, side, front, width: size.width, height: size.height * stretch };
    const early = random() < plan.early ? 1 : 0;
    const lean = !early && block.height > 30 && random() < 0.22 ? 1 : 0;
    const attach = createFall(chunk, block.s, side, front, { lean, early });
    const place = { s: block.s, x: side * (front + size.depth / 2), yaw: (side > 0 ? 0 : Math.PI) + (random() - 0.5) * 0.05, sy: stretch };
    placeStreetBuilding(chunk, attach, name, place, lookOf(spec, spec.shops, random, plan.tints));
    addMound(chunk, block.s + (random() - 0.5) * size.width * 0.7, side * (front - 1.4), 0.9 + random() * 0.5, plan.rubble);
    if (spec.shops) addAwnings(chunk, attach, block);
    addSigns(chunk, attach, block, plan.signs);
    chunk.building(block.s, side * front, block.height, early);
    if (random() < plan.fires && !early) addFire(chunk, { s: block.s + (random() - 0.5) * size.width * 0.5, x: side * (front - 0.4), y: 5 + random() * 12 }, 1.3 + random(), block.s);
    s += size.width + 0.6 + plan.gap * random();
  }
}

const BACK_ROW = ['cornerOffice', 'steppedStone', 'balconySlab', 'shearedTower', 'notchedFlats'];

/** One building behind the street front, reusing the distant models. */
export function addBackBuilding(chunk, side, near, spread, { tall, tints, scale = 1 }) {
  const { random } = chunk;
  const name = pick(random, tall ? Object.keys(TOWERS) : BACK_ROW);
  const spec = tall ? TOWERS[name] : STREET_BUILDINGS[name];
  const s = chunk.from + random() * chunk.length;
  const front = near + random() * spread;
  const size = scale * (0.85 + random() * 0.4);
  const attach = createFall(chunk, s, side, front);
  const look = lookOf(spec, false, random, tints);
  const place = { s, x: side * (front + (footprintOf(spec).depth / 2) * size), yaw: Math.floor(random() * 4) * (Math.PI / 2) + (random() - 0.5) * 0.3, sx: size, sy: size * (0.85 + random() * 0.4), sz: size };
  attach(tall ? name : `${name}Far`, place, look.tint, look.style, look.seed);
}
