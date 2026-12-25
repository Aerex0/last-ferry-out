import * as THREE from 'three';
import { clearingEnd, FERRY_BERTH, nearestOccurrence, TERMINAL } from '../landmarks/landmarkPlan.js';
import { quayCrane } from '../landmarks/structures.js';
import { addBackBuilding, addBuildingRow } from './city.js';
import { addLamp } from './downtown.js';
import { addContact, addDebrisField, addFire, addGlow, addRubblePile, addSmoke, scanned } from './kit.js';
import { HARBOR_SHAPES } from './scannedShapes.js';

const TINTS = ['#e0c8b4', '#c8b8aa', '#a8a4a4', '#d0b098'].map((hex) => new THREE.Color(hex));
const PAINTS = ['#8a3a22', '#2f5a70', '#5a6a3a', '#a8791f', '#8f8f88', '#6a2f3a'].map((hex) => new THREE.Color(hex));
const WHITE = new THREE.Color(1, 1, 1);
const RUBBLE = '#c8bcae';
const CRANE_SPACING = 145;
const FUNNEL_PUFFS = 11;
const FUNNEL_SMOKE = new THREE.Color(0.13, 0.11, 0.11);

const WAREHOUSES = {
  front: 16.5,
  buildings: ['warehouse', 'factory', 'brickCourt', 'notchedFlats'],
  tints: TINTS,
  signs: 0.3,
  rubble: RUBBLE,
  early: 0.08,
  fires: 0.12,
  gap: 6,
};

/** Things that stand around on the quay: [kind, half width, half length] of the shade under them. */
const CARGO = [['drums', 1, 1.6], ['buoys', 1, 1.9], ['crates', 0.9, 0.9], ['jersey', 0.6, 1.9], ['barrels', 0.6, 1.3], ['tyres', 0.7, 1.4]];

export function harborKinds({ materials, models }) {
  return {
    quayCrane: { geometry: quayCrane(), perChunk: 1, material: materials.prop, attributes: { aPower: 1 }, castShadow: true, reflected: true },
    drums: scanned(models, HARBOR_SHAPES.drums, 6, { castShadow: true }),
    buoys: scanned(models, HARBOR_SHAPES.buoys, 6, { castShadow: true }),
    mooring: scanned(models, HARBOR_SHAPES.mooring, 8, { nearOnly: true }),
  };
}

/** The ferry's cargo: [kind, metres behind its middle, metres right of it, paint]. One place in the first row is still free. */
const ON_BOARD = [
  ['car', 36, 3.1, '#8a2f24'], ['car', 35.4, 6.1, '#c9c3b4'], ['car', 36.2, -6.1, '#2f4654'],
  ['car', 29.7, 3.1, '#d2cdc2'], ['bus', 20, -4.4, '#c9c2b2'], ['bus', 17, 4.6, '#b9702a'],
  ['car', 7, 6.2, '#4a5a48'], ['car', 6.4, -6.2, '#7d8a90'], ['car', 0.6, 6.1, '#b98a3a'], ['car', -31, 3.2, '#a4a097'],
];
/** Lights that shine far: [metres past the middle of the pier, metres right of the road, height, size, colour, strength]. */
const BEACONS = [
  [39.5, 0, 22.8, 5, '#ffe2b4', 0.5], [74.5, 0, 22.8, 5, '#ffe2b4', 0.5], [18.5, -6, 5.4, 3.4, '#ffdca8', 0.4], [18.5, 6, 5.4, 3.4, '#ffdca8', 0.4],
  [6.6, -6.4, 11, 2.4, '#ff3a22', 0.4], [6.6, 6.4, 11, 2.4, '#ff3a22', 0.4],
];

/** The view from the car's berth to the ferry stays free of lamp posts. */
const inFrontOfFerry = (s) => Math.abs(s - nearestOccurrence(TERMINAL, s) - 25) < 60;

const craneNear = (s) => Math.abs(s - Math.round(s / CRANE_SPACING) * CRANE_SPACING) < 11;

/** Container blocks along the quay, with gaps left open to the water and the low sun. */
function addContainerStacks(chunk) {
  const { random } = chunk;
  chunk.every(21, (s) => {
    if (random() < 0.42 || craneNear(s) || clearingEnd(s - 4, s + 4, -1) !== null) return;
    const rows = 1 + Math.floor(random() * 2);
    for (let row = 0; row < rows; row++) {
      const height = 1 + Math.floor(random() * 3.4);
      const x = -(16 + row * 2.9);
      addContact(chunk, s, x, 1.7, 3.5);
      for (let level = 0; level < height; level++) {
        const slipped = level === height - 1 && random() < 0.4;
        const paint = PAINTS[Math.floor(random() * PAINTS.length)];
        const turn = random() < 0.5 ? Math.PI : 0;
        const place = { s: s + (random() - 0.5) * 0.4, x, y: 0.1 + level * 2.6, yaw: turn + (slipped ? 0.35 : 0.03) * (random() - 0.5) * 2, roll: slipped ? (random() - 0.5) * 0.16 : 0 };
        chunk.add('container', place, paint);
      }
    }
  });
}

function addCargo(chunk, side, line, spread, count) {
  const { random } = chunk;
  for (let i = 0; i < count; i++) {
    const [kind, halfWidth, halfLength] = CARGO[Math.floor(random() * CARGO.length)];
    const place = { s: chunk.from + random() * chunk.length, x: side * (line + random() * spread), y: 0.12, yaw: random() * 6 };
    chunk.add(kind, place);
    addContact(chunk, place.s, place.x, halfWidth, halfLength, place.yaw);
  }
}

function addQuay(chunk) {
  const { random } = chunk;
  chunk.every(9, (s) => chunk.add('mooring', { s, x: -25.6, y: 0.1 }));
  chunk.every(CRANE_SPACING, (s) => {
    if (s + 20 > chunk.legEnd || clearingEnd(s - 25, s + 25, -1) !== null) return;
    const toppled = random() < 0.35;
    chunk.add('quayCrane', { s, x: -20.6, roll: toppled ? 0.09 : 0, yaw: (random() - 0.5) * 0.7 }, WHITE, [1]);
  });
  chunk.every(48, (s) => {
    if (clearingEnd(s, s + 20, -1) !== null) return;
    const adrift = { s: s + random() * 20, x: -(31 + random() * 14), y: -1.9, yaw: random() * 6, roll: (random() - 0.5) * 0.5 };
    chunk.add('boat', adrift, PAINTS[Math.floor(random() * PAINTS.length)], [1]);
  });
  addCargo(chunk, -1, 13, 1.6, 3);
  const rubble = chunk.from + random() * chunk.length;
  if (clearingEnd(rubble, rubble, -1) === null) addRubblePile(chunk, rubble, -(12.6 + random()), 0.8, '#7a7066');
}

/** One soft trail: many puffs close together. */
function addFunnelSmoke(chunk, place) {
  for (let i = 0; i < FUNNEL_PUFFS; i++) chunk.add('smoke', { ...place, sx: 2.6, sy: 2.6 }, FUNNEL_SMOKE, [i / FUNNEL_PUFFS, 17, chunk.random(), 0]);
}

/** What makes the ferry look ready to leave: cars on its deck, lamps and smoke from the funnel. */
function addFerryLife(chunk) {
  const pier = nearestOccurrence(TERMINAL, chunk.from);
  const isHere = (s) => s >= chunk.from && s < chunk.to;
  const middle = pier + FERRY_BERTH.ahead;
  for (const [kind, behind, x, paint] of ON_BOARD) {
    if (isHere(middle - behind)) chunk.add(kind, { s: middle - behind, x: FERRY_BERTH.x + x, y: 0.8 }, new THREE.Color(paint), [1]);
  }
  for (const [ahead, x, y, size, hex, strength] of BEACONS) {
    if (isHere(pier + ahead)) addGlow(chunk, { s: pier + ahead, x: FERRY_BERTH.x + x, y }, size, hex, strength);
  }
  if (isHere(middle)) addFunnelSmoke(chunk, { s: middle, x: FERRY_BERTH.x, y: 19.4 });
}

export function buildHarbor(chunk) {
  const { random, length } = chunk;
  addBuildingRow(chunk, 1, WAREHOUSES);
  addBackBuilding(chunk, 1, 40, 20, { tall: false, tints: TINTS });
  addBackBuilding(chunk, 1, 70, 50, { tall: true, tints: TINTS });
  addContainerStacks(chunk);
  addQuay(chunk);
  addFerryLife(chunk);
  addCargo(chunk, 1, 12.8, 1.4, 2);
  if (clearingEnd(chunk.from, chunk.to, -1) === null) addDebrisField(chunk, 13.4, 2, RUBBLE);
  chunk.every(30, (s) => {
    addLamp(chunk, s, 1, 0.75);
    if (!inFrontOfFerry(s + 15)) addLamp(chunk, s + 15, -1, 0.75);
  });
  if (random() < length / 90) {
    const s = chunk.from + random() * length;
    addFire(chunk, { s, x: 13.6 + random() * 2, y: 0 }, 1.1 + random());
    addSmoke(chunk, { s, x: 16, y: 2 }, 2.4, 26);
  }
  if (random() < 0.3) addSmoke(chunk, { s: chunk.from + random() * length, x: 34 + random() * 30, y: 10 }, 7, 65);
}
