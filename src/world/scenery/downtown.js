import * as THREE from 'three';
import { burstBetween } from '../buildings/burstPlan.js';
import { opensToSea } from '../landmarks/landmarkPlan.js';
import { CROSSING, isLampLit, LAMP_SPACING } from '../roadLayout.js';
import { addBackBuilding, addBackStreet, addBuildingRow, addWaterfront, cityKinds, pick } from './city.js';
import { addContact, addDebrisField, addFire, addGlow, addRubblePile, addSmoke, scanned } from './kit.js';
import * as shapes from './kitGeometry.js';
import { STREET_SHAPES } from './scannedShapes.js';
import { isTaken } from './setPieces.js';
import { leafLitter, streetTree } from './streetTree.js';
import { looseWire, TRAM_LINE, tramPole, tramWires } from './tram.js';
import { carPaint } from './vehicles.js';

const colours = (list) => list.map((hex) => new THREE.Color(hex));
/** Washes over the photographed fronts, by the style of the building: warm ones where the sun falls, every colour in the shade. */
const SUNLIT = {
  stone: colours(['#f0c27e', '#e9ab88', '#f3e2ba', '#e6dccb', '#dcae8f']),
  brick: colours(['#f6ecd6', '#f0d3a4', '#e6b79a', '#e6e0d2']),
  ribbon: colours(['#efe4d0', '#ecd3a2', '#e2bb9b', '#dedbd2']),
  glass: colours(['#e8e6e0', '#c6d6d0', '#ead2a6']),
};
const SHADED = {
  stone: colours(['#e8b46a', '#dd9474', '#a7bd9a', '#9dbbcc', '#f0dfb4', '#dcdcd6', '#c98f86']),
  brick: colours(['#f4ead2', '#a9bfae', '#9db7c6', '#e8c98c', '#d9a090', '#e4e2da']),
  ribbon: SUNLIT.ribbon,
  glass: SUNLIT.glass,
};
const FOLIAGE = colours(['#b3862c', '#946023', '#7f8033', '#5a6a34', '#8f4a28']);
const WHITE = new THREE.Color(1, 1, 1);
const RUBBLE = '#d8d8d4';

const STREET_WALL = {
  front: 16,
  signs: 0.4,
  litShops: 0.6,
  rubble: RUBBLE,
  early: 0.05,
  lean: 0.05,
  fires: 0.09,
  gap: 2.5,
};
/** Tall on the left, low on the right where the sun stands, so that its light crosses the street and climbs the left fronts. */
const SIDES = {
  [-1]: { ...STREET_WALL, tints: SUNLIT, buildings: ['cornerOffice', 'steppedStone', 'balconySlab', 'bowFront', 'shearedTower', 'notchedFlats', 'brickCourt'], towers: 52 },
  1: { ...STREET_WALL, tints: SHADED, buildings: ['house', 'house', 'house', 'gableHouse', 'gableHouse', 'brickCourt'], towers: 135 },
};

export function downtownKinds(assets) {
  const { materials, models } = assets;
  const prop = (geometry, perChunk, options) => ({
    geometry,
    perChunk,
    material: materials.prop,
    attributes: { aPower: 1 },
    ...options,
  });
  const tree = streetTree();
  return {
    ...cityKinds(assets),
    treeWood: { levels: tree.wood, material: materials.prop, attributes: { aPower: 1 }, perChunk: 14, castShadow: true, receiveShadow: true, reflected: true },
    treeLeaves: { levels: tree.leaves, material: materials.leaves, depthMaterial: materials.leafShadow, attributes: { aBare: 1 }, perChunk: 14, castShadow: true, reflected: true },
    leafLitter: { geometry: leafLitter(), material: materials.leaves, attributes: { aBare: 1 }, perChunk: 14, nearOnly: true, receiveShadow: true },
    tramPole: prop(tramPole(), 5, { reflected: true }),
    tramWires: prop(tramWires(), 5),
    looseWire: prop(looseWire(), 2),
    hydrant: scanned(models, STREET_SHAPES.hydrant, 3, { nearOnly: true }),
    utilityBox: scanned(models, STREET_SHAPES.utilityBox, 4, { nearOnly: true }),
    streetBollard: scanned(models, STREET_SHAPES.streetBollard, 3, { nearOnly: true }),
    cone: scanned(models, STREET_SHAPES.cone, 3, { nearOnly: true }),
    cable: prop(shapes.cable(), 3, { nearOnly: true }),
    skywalk: prop(shapes.skywalk(), 1, { castShadow: true, receiveShadow: true }),
  };
}

export function addLamp(chunk, s, side, working) {
  if (s >= chunk.to) return;
  const { random } = chunk;
  const lean = random() < 0.25 ? 0.1 + random() * 0.4 : 0;
  const power = random() > working ? 0 : random() < 0.15 ? -random() : 1;
  chunk.add('lamp', { s, x: side * 10.4, yaw: side > 0 ? 0 : Math.PI, roll: -lean }, WHITE, [power]);
  if (power && !lean) addGlow(chunk, { s, x: side * 9.1, y: 7.75 }, 2, '#ffb45a', 0.8, power < 0 ? 3 : 0);
}

/** Things a street has along its kerb and along its fronts: [kind, distance from the centre line, half width, half length]. */
const KERB = [['hydrant', 8.7, 0.35, 0.35], ['streetBollard', 8.6, 0.35, 1.9], ['cone', 8.8, 0.5, 2]];
const FRONT = [['cabinet', 14, 0.8, 0.9], ['bins', 13.4, 0.9, 1.6], ['bags', 13.6, 0.8, 1.1], ['bench', 12.6, 0.7, 1.4], ['utilityBox', 14, 0.6, 0.7], ['cartons', 13.2, 0.7, 0.9]];

function addFittings(chunk, side) {
  const { random } = chunk;
  const stand = ([kind, x, halfWidth, halfLength]) => {
    const place = { s: chunk.from + random() * chunk.length, x: side * (x + random() * 0.5), y: 0.14, yaw: (side > 0 ? 0 : Math.PI) + (random() - 0.5) * 0.3 };
    chunk.add(kind, place);
    addContact(chunk, place.s, place.x, halfWidth, halfLength, place.yaw);
  };
  stand(KERB[Math.floor(random() * KERB.length)]);
  for (let i = 0; i < 2; i++) stand(FRONT[Math.floor(random() * FRONT.length)]);
}

const KERB_SLOT = 6;
/** Metres before and after the beginning of a bursting building where nothing stands in the way of its front. */
const BURST_ROOM = [8, 24];

const nearCrossing = (s, reach) => Math.abs(((s - CROSSING.at + CROSSING.spacing * 1.5) % CROSSING.spacing) - CROSSING.spacing / 2) < reach;

function plantTree(chunk, s, side) {
  const { random } = chunk;
  const size = 0.72 + random() * 0.38;
  const place = { s, x: side * 12.4, y: 0.12, yaw: random() * 6, roll: (random() - 0.5) * 0.16, sx: size, sy: size * (0.9 + random() * 0.35), sz: size };
  const tint = pick(random, FOLIAGE);
  const bare = random() < 0.3 ? 0.55 + random() * 0.35 : random() * 0.4;
  chunk.add('treeWood', place, WHITE, [0]);
  chunk.add('treeLeaves', place, tint, [bare]);
  chunk.add('leafLitter', { s: s + random() - 0.5, x: side * 12.4, y: 0.165, yaw: side > 0 ? 0 : Math.PI, sz: 0.9 + random() * 0.6 }, tint, [0]);
  addContact(chunk, s, place.x, 1.1, 1.1);
}

function parkCar(chunk, s, side) {
  const { random } = chunk;
  const place = { s, x: side * 9.4, y: 0.13, yaw: (random() - 0.5) * 0.12 + (random() < 0.5 ? Math.PI : 0) };
  chunk.add('car', place, carPaint(random()), [0]);
  addContact(chunk, s, place.x, 1.35, 2.7, place.yaw);
}

/** Trees and parked cars along one kerb, wherever no lamp, crossing or authored scene takes the room. */
function furnishKerb(chunk, side) {
  const { random } = chunk;
  for (let s = chunk.from + KERB_SLOT / 2; s < chunk.to; s += KERB_SLOT) {
    if (isTaken(chunk, s, side, 9) || nearCrossing(s, 9) || burstBetween(s - BURST_ROOM[1], s + BURST_ROOM[0], side)) continue;
    const alongLamps = (s + (side > 0 ? 0 : LAMP_SPACING / 2)) % LAMP_SPACING;
    if (alongLamps > 4 && alongLamps < LAMP_SPACING - 4 && random() < 0.6) plantTree(chunk, s, side);
    if (random() < 0.4) parkCar(chunk, s, side);
  }
}

/** Poles on both sides and the wires over the inner lanes. Here and there one has snapped and still throws sparks. */
function addTramLine(chunk) {
  const { random } = chunk;
  chunk.every(15, (s) => chunk.add('tramWires', { s: s + 7.5, x: 0 }, WHITE, [0]));
  chunk.every(LAMP_SPACING, (start) => {
    const s = start + 8;
    for (const side of [-1, 1]) chunk.add('tramPole', { s, x: side * TRAM_LINE.pole, yaw: side > 0 ? 0 : Math.PI }, WHITE, [0]);
    if (random() > 0.3) return;
    const side = random() < 0.5 ? -1 : 1;
    chunk.add('looseWire', { s, x: side * TRAM_LINE.pole, yaw: side > 0 ? 0 : Math.PI }, WHITE, [-random()]);
    addGlow(chunk, { s: s - side * 3.6, x: side * (TRAM_LINE.pole + 0.6), y: 0.3 }, 1.3, '#9fd2ff', 0.7, 2 + random());
  });
}

function addStreetFurniture(chunk, sides) {
  const { random } = chunk;
  chunk.every(LAMP_SPACING, (s) => {
    for (const side of [-1, 1]) {
      const at = s + (side > 0 ? 0 : LAMP_SPACING / 2);
      addLamp(chunk, at, side, isLampLit(at, side) ? 1 : 0);
    }
  });
  if (sides.length > 1) chunk.every(CROSSING.spacing, (start) => {
    const s = start + CROSSING.at - CROSSING.light;
    chunk.add('trafficLight', { s, x: 10.9, roll: (random() - 0.5) * 0.25 }, WHITE, [1]);
    addGlow(chunk, { s, x: 9.6, y: 7.9 }, 1.1, '#ff2010', 1);
    chunk.add('trafficLight', { s: s + CROSSING.light * 2, x: -10.9, yaw: Math.PI, roll: (random() - 0.5) * 0.25 }, WHITE, [0]);
  });
  addTramLine(chunk);
  for (const side of sides) furnishKerb(chunk, side);
  addDebrisField(chunk, 13.6, 3, RUBBLE);
  for (const side of [-1, 1]) {
    addRubblePile(chunk, chunk.from + random() * chunk.length, side * (10 + random() * 2), 1 + random() * 0.5, RUBBLE);
    addFittings(chunk, side);
  }
  if (sides.length > 1 && random() < 0.6) {
    chunk.add('cable', { s: chunk.from + random() * chunk.length, x: 0, y: 12.5 + random() * 6, roll: (random() - 0.5) * 0.2, sx: 36 }, WHITE, [1]);
  }
}

function addSkyFires(chunk, sides) {
  const { random } = chunk;
  const side = pick(random, sides);
  const s = chunk.from + random() * chunk.length;
  if (random() < 0.45) addSmoke(chunk, { s, x: side * (26 + random() * 24), y: 14 + random() * 25 }, 6 + random() * 5, 60);
  if (random() < 0.35) {
    addFire(chunk, { s, x: -side * (13 + random() * 2), y: 0 }, 0.9 + random() * 0.8);
    addSmoke(chunk, { s, x: -side * 15, y: 1.5 }, 1.8, 16);
  }
}

export function buildDowntown(chunk) {
  const { random, length } = chunk;
  const sides = opensToSea(chunk.from) ? [1] : [-1, 1];
  const isShore = sides.length > 1 && opensToSea(chunk.from - 1);
  if (isShore) addWaterfront(chunk, chunk.from + 1, 36, 120, SUNLIT);
  for (const side of sides) {
    const plan = SIDES[side];
    addBuildingRow(chunk, side, plan);
    if (isShore && side < 0) continue;
    if (side > 0) addBackStreet(chunk, side, 40, plan.tints);
    else if (random() < length / 60) addBackBuilding(chunk, side, 36, 12, { tall: false, tints: plan.tints });
    addBackBuilding(chunk, side, plan.towers, 24, { tall: true, tints: plan.tints });
    if (random() < 0.7) addBackBuilding(chunk, side, plan.towers + 38, 60, { tall: true, tints: plan.tints });
  }
  addStreetFurniture(chunk, sides);
  addSkyFires(chunk, sides);
  if (chunk.index % 9 === 4) chunk.add('skywalk', { s: chunk.from + length / 2, x: 0 }, WHITE, [1]);
}
