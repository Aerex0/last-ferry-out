import * as THREE from 'three';
import { SIGN_ROWS } from '../textures.js';
import { addFire, addGlow, addRubblePile, addSmoke } from './kit.js';
import * as shapes from './kitGeometry.js';

const TINTS = ['#c9d4de', '#e6dccb', '#9fb0be', '#d8c3b4', '#b9b9b4'].map((hex) => new THREE.Color(hex));
const NEON = ['#ff2d78', '#24e0ff', '#ffb428', '#7cff5a', '#b45cff', '#ff5030'].map((hex) => new THREE.Color(hex));
const SHOPS = ['#ffb060', '#70d8ff', '#ff6a9a', '#d8ffd0'];
const WHITE = new THREE.Color(1, 1, 1);
const colour = new THREE.Color();

export function downtownKinds({ materials }) {
  const falling = (geometry, material, perChunk, options = {}) => ({
    geometry,
    material,
    perChunk,
    depthMaterial: materials.facadeDepth,
    attributes: { aFall: 4, aInfo: 4 },
    unbounded: true,
    ...options,
  });
  const prop = (geometry, perChunk, options) => ({
    geometry,
    perChunk,
    material: materials.prop,
    attributes: { aPower: 1 },
    ...options,
  });
  const crown = (seed) => falling(shapes.tornCrown(seed), materials.falling, 8, { nearOnly: true, castShadow: true });
  return {
    tower: falling(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), materials.facade, 34, {
      castShadow: true,
      receiveShadow: true,
      reflected: true,
    }),
    crownA: crown(2),
    crownB: crown(9),
    rebar: falling(shapes.rebar(), materials.falling, 8, { nearOnly: true }),
    sign: falling(new THREE.PlaneGeometry(1, 1), materials.sign, 16, { reflected: true, renderOrder: 2 }),
    shop: falling(shapes.shopFront(), materials.falling, 14, { reflected: true }),
    cable: prop(shapes.cable(), 3, { nearOnly: true }),
    skywalk: prop(shapes.skywalk(), 1, { castShadow: true, receiveShadow: true }),
    crane: prop(shapes.crane(), 1, { reflected: true }),
    container: prop(shapes.container(), 8, { castShadow: true, receiveShadow: true }),
  };
}

/** Everything sharing a building's fall record topples together. */
function createFall(chunk, s, side, front, lean) {
  const pivot = chunk.point(s, side * front, 0);
  const values = [pivot.x, pivot.z, chunk.yaw(s), side * Math.max(1, s), 0, 0, lean ? 1 : 0, 0];
  return (kind, place, tint, style = 0, seed = 0) => {
    values[4] = style;
    values[5] = seed;
    chunk.add(kind, place, tint, values);
  };
}

function addTornTop(chunk, attach, { s, x, side, width, depth, height }) {
  const { random } = chunk;
  const crownHeight = 3 + random() * 7;
  const kind = random() < 0.5 ? 'crownA' : 'crownB';
  attach(kind, { s, x, y: height, sx: depth, sy: crownHeight, sz: width }, WHITE);
  attach(
    'slab',
    { s: s + (random() - 0.5) * 5, x: x - side * 2, y: height - 0.2, roll: side * (0.1 + random() * 0.3), sx: depth, sy: 0.35, sz: width * 0.6 },
    colour.setRGB(0.25, 0.24, 0.23),
    1,
    99,
  );
  attach('rebar', { s, x, y: height, sx: 1.4, sy: 1.6, sz: 1.4 }, WHITE);
}

function addSigns(chunk, attach, { s, side, front, width }) {
  const { random } = chunk;
  const row = () => Math.floor(random() * SIGN_ROWS);
  const tint = () => colour.copy(NEON[Math.floor(random() * NEON.length)]).multiplyScalar(2.6);
  const facing = -side * Math.PI * 0.5;
  if (random() < 0.65) {
    const length = Math.min(width - 2, 5 + random() * 6);
    const y = 4.6 + random() * 9;
    attach('sign', { s, x: side * (front - 0.12), y, yaw: facing, sx: length, sy: length / 6 }, tint(), row());
    addGlow(chunk, { s, x: side * (front - 0.8), y }, length * 0.75, `#${tint().multiplyScalar(0.38).getHexString()}`, 0.22);
  }
  if (random() < 0.4) {
    const length = 4 + random() * 4;
    attach(
      'sign',
      { s: s - width * 0.4, x: side * (front - 1), y: 6 + random() * 5, roll: Math.PI / 2, sx: length, sy: 1.2 },
      tint(),
      row(),
    );
  }
}

function addShopFront(chunk, attach, { s, side, front, width }) {
  const { random } = chunk;
  const lit = random() < 0.7;
  colour.set(SHOPS[Math.floor(random() * SHOPS.length)]).multiplyScalar(lit ? 0.32 : 0.04);
  attach('shop', { s, x: side * (front - 0.25), y: 0, sx: side, sz: width - 1.5 }, colour);
}

function addFrontTower(chunk, s, side, width, harbor) {
  const { random } = chunk;
  const front = 16 + random() * 3;
  const depth = 10 + random() * 8;
  const tall = random() < (harbor ? 0.05 : 0.18);
  const height = tall ? 75 + random() * 65 : (harbor ? 10 : 20) + random() * (harbor ? 26 : 48);
  const lean = height > 40 && random() < 0.08;
  const attach = createFall(chunk, s, side, front, lean);
  const x = side * (front + depth / 2);
  const style = Math.floor(random() * 4);
  const tint = TINTS[Math.floor(random() * TINTS.length)];
  const seed = Math.floor(random() * 997) / 10;
  attach('tower', { s, x, sx: depth, sy: height, sz: width }, tint, style, seed);
  const block = { s, side, front, width, depth, height, x };
  if (height > 42 && random() < 0.5) {
    block.width = width * 0.7;
    block.depth = depth * 0.7;
    const extra = 8 + random() * 22;
    attach('tower', { s, x, y: height, sx: block.depth, sy: extra, sz: block.width }, tint, style, seed + 3);
    block.height += extra;
  }
  if (random() < 0.45) addTornTop(chunk, attach, block);
  addShopFront(chunk, attach, { s, side, front, width });
  addSigns(chunk, attach, { s, side, front, width });
  chunk.building(s, side * front, block.height);
  if (random() < 0.07) addFire(chunk, { s: s + (random() - 0.5) * width * 0.6, x: side * (front - 0.7), y: 5 + random() * 18 }, 1.4 + random());
}

function addDistantTowers(chunk, side) {
  const { random, from, length } = chunk;
  const tower = (nearX, spreadX, minHeight, spreadHeight, width) => {
    const s = from + random() * length;
    const front = nearX + random() * spreadX;
    const depth = 12 + random() * 14;
    const height = minHeight + random() * spreadHeight;
    const attach = createFall(chunk, s, side, front, false);
    attach(
      'tower',
      { s, x: side * (front + depth / 2), sx: depth, sy: height, sz: width + random() * 10 },
      TINTS[Math.floor(random() * TINTS.length)],
      Math.floor(random() * 4),
      random() * 90,
    );
  };
  if (random() < length / 60) tower(38, 14, 30, 80, 14);
  tower(50, 25, 45, 100, 14);
  if (random() < 0.8) tower(85, 70, 60, 110, 18);
}

function addStreetFurniture(chunk, harbor) {
  const { random } = chunk;
  chunk.every(30, (s) => {
    for (const side of [-1, 1]) addLamp(chunk, s + (side > 0 ? 0 : 15), side);
  });
  if (chunk.index % 3 === 0) {
    chunk.every(60, (s) => {
      chunk.add('trafficLight', { s: s + 20, x: 8.9 }, WHITE, [1]);
      addGlow(chunk, { s: s + 20, x: 7.9, y: 6.3 }, 1.2, '#ff2010', 1.4);
    });
  }
  for (const side of [-1, 1]) {
    if (random() < 0.5) {
      chunk.add(
        'car',
        { s: chunk.from + random() * chunk.length, x: side * (10 + random()), y: 0.1, yaw: (random() - 0.5) * 0.7 },
        colour.setHSL(random(), 0.35, 0.08 + random() * 0.2),
        [1],
      );
    }
    for (let i = 0; i < 2; i++) {
      addRubblePile(chunk, chunk.from + random() * chunk.length, side * (13 + random() * 2.5), 1 + random() * 1.6, '#55524e');
    }
    addRubblePile(chunk, chunk.from + random() * chunk.length, side * (8.8 + random() * 2), 0.45, '#4a4744');
  }
  if (!harbor && random() < 0.55) {
    chunk.add('cable', { s: chunk.from + random() * chunk.length, x: 0, y: 11 + random() * 6, roll: (random() - 0.5) * 0.2, sx: 36 }, WHITE, [1]);
  }
}

function addLamp(chunk, s, side) {
  if (s >= chunk.to) return;
  const { random } = chunk;
  const lean = random() < 0.14 ? 0.1 + random() * 0.25 : 0;
  const power = random() < 0.15 ? 0 : random() < 0.1 ? -random() : 1;
  chunk.add('lamp', { s, x: side * 9.2, yaw: side > 0 ? 0 : Math.PI, roll: -lean }, WHITE, [power]);
  if (power && !lean) addGlow(chunk, { s, x: side * 7.9, y: 7.75 }, 2.2, '#ffb45a', 0.9, power < 0 ? 3 : 0);
}

function addHarborYard(chunk) {
  const { random } = chunk;
  for (let i = 0; i < 3; i++) {
    const side = random() < 0.5 ? -1 : 1;
    const s = chunk.from + random() * chunk.length;
    colour.setHSL(random() < 0.5 ? 0.03 : 0.55, 0.6, 0.12 + random() * 0.1);
    chunk.add('container', { s, x: side * 13.8, y: 0.1, yaw: (random() - 0.5) * 0.3 }, colour, [1]);
    if (random() < 0.4) chunk.add('container', { s, x: side * 13.8, y: 2.7, yaw: (random() - 0.5) * 0.5 }, colour, [1]);
  }
  if (chunk.index % 3 === 0) {
    const side = chunk.index % 2 ? 1 : -1;
    const s = chunk.from + chunk.length / 2;
    chunk.add('crane', { s, x: side * 27, yaw: side > 0 ? 0 : Math.PI }, WHITE, [1]);
    addGlow(chunk, { s, x: side * 27, y: 49 }, 3, '#ff2010', 1.2, 2);
  }
}

function addSkyFires(chunk) {
  const { random } = chunk;
  if (random() < 0.3) {
    const side = random() < 0.5 ? -1 : 1;
    addSmoke(chunk, { s: chunk.from + random() * chunk.length, x: side * (26 + random() * 24), y: 14 + random() * 25 }, 6 + random() * 5, 60);
  }
  if (random() < 0.3) {
    const side = random() < 0.5 ? -1 : 1;
    const s = chunk.from + random() * chunk.length;
    addFire(chunk, { s, x: side * (13 + random() * 2), y: 0 }, 0.9 + random() * 0.8);
    addSmoke(chunk, { s, x: side * 15, y: 1.5 }, 1.8, 16);
  }
}

export function buildDowntown(chunk) {
  const { random } = chunk;
  const harbor = chunk.zone === 'harbor';
  for (const side of [-1, 1]) {
    let s = chunk.from;
    while (s < chunk.to - 6) {
      const width = Math.min(chunk.to - s, 12 + random() * 12);
      addFrontTower(chunk, s + width / 2, side, width, harbor);
      s += width + 0.5 + random() * 3;
    }
    addDistantTowers(chunk, side);
  }
  addStreetFurniture(chunk, harbor);
  addSkyFires(chunk);
  if (harbor) addHarborYard(chunk);
  else if (chunk.index % 9 === 4) chunk.add('skywalk', { s: chunk.from + chunk.length / 2, x: 0 }, WHITE, [1]);
}
