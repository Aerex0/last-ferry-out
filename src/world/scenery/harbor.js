import * as THREE from 'three';
import { addBackBuilding, addBuildingRow } from './city.js';
import { addLamp } from './downtown.js';
import { addDebrisField, addFire, addGlow, addRubblePile, addSmoke } from './kit.js';
import { clearingEnd } from '../landmarks/landmarkPlan.js';
import * as props from './propGeometry.js';

const TINTS = ['#e0c8b4', '#c8b8aa', '#a8a4a4', '#d0b098'].map((hex) => new THREE.Color(hex));
const PAINTS = ['#8a3a22', '#2f5a70', '#5a6a3a', '#a8791f', '#8f8f88', '#6a2f3a'].map((hex) => new THREE.Color(hex));
const WHITE = new THREE.Color(1, 1, 1);
const RUBBLE = '#c8bcae';
const CRANE_SPACING = 145;

const WAREHOUSES = {
  front: 16.5,
  buildings: ['warehouse', 'warehouse', 'brickCourt', 'villa', 'notchedFlats'],
  tints: TINTS,
  signs: 0.3,
  rubble: RUBBLE,
  early: 0.08,
  fires: 0.12,
  gap: 6,
};

export function harborKinds({ materials }) {
  const prop = (geometry, perChunk, options) => ({
    geometry,
    perChunk,
    material: materials.prop,
    attributes: { aPower: 1 },
    castShadow: true,
    ...options,
  });
  return {
    quayCrane: prop(props.quayCrane(), 1, { reflected: true }),
    bollard: prop(props.bollard(), 8, { nearOnly: true, castShadow: false }),
  };
}

/** Container blocks along the quay, with gaps left open to the water and the low sun. */
function addContainerStacks(chunk) {
  const { random } = chunk;
  chunk.every(21, (s) => {
    if (random() < 0.42 || clearingEnd(s - 4, s + 4, -1) !== null) return;
    const rows = 1 + Math.floor(random() * 2);
    for (let row = 0; row < rows; row++) {
      const height = 1 + Math.floor(random() * 3.4);
      for (let level = 0; level < height; level++) {
        const slipped = level === height - 1 && random() < 0.4;
        const paint = PAINTS[Math.floor(random() * PAINTS.length)];
        const place = { s: s + (random() - 0.5) * 0.4, x: -(16 + row * 2.9), y: 0.1 + level * 2.6, yaw: (slipped ? 0.35 : 0.03) * (random() - 0.5) * 2, roll: slipped ? (random() - 0.5) * 0.16 : 0 };
        chunk.add('container', place, paint, [1]);
      }
    }
  });
}

function addQuay(chunk) {
  const { random } = chunk;
  chunk.every(9, (s) => chunk.add('bollard', { s, x: -25.6, y: 0.1 }, WHITE, [1]));
  chunk.every(CRANE_SPACING, (s) => {
    if (s + 20 > chunk.legEnd || clearingEnd(s - 25, s + 25, -1) !== null) return;
    const toppled = random() < 0.35;
    chunk.add('quayCrane', { s, x: -28, roll: toppled ? 0.12 : 0, yaw: (random() - 0.5) * 0.1 }, WHITE, [1]);
    addGlow(chunk, { s, x: -28, y: 48.6 }, 3, '#ff2010', 1.2, 2);
  });
  chunk.every(48, (s) => {
    const adrift = { s: s + random() * 20, x: -(31 + random() * 14), y: -1.9, yaw: random() * 6, roll: (random() - 0.5) * 0.5 };
    chunk.add('boat', adrift, PAINTS[Math.floor(random() * PAINTS.length)], [1]);
  });
  addRubblePile(chunk, chunk.from + random() * chunk.length, -(12.6 + random()), 0.8, '#7a7066');
}

export function buildHarbor(chunk) {
  const { random, length } = chunk;
  addBuildingRow(chunk, 1, WAREHOUSES);
  addBackBuilding(chunk, 1, 40, 20, { tall: false, tints: TINTS });
  addBackBuilding(chunk, 1, 70, 50, { tall: true, tints: TINTS });
  addContainerStacks(chunk);
  addQuay(chunk);
  addDebrisField(chunk, 13.4, 2, RUBBLE);
  chunk.every(30, (s) => {
    addLamp(chunk, s, 1, 0.75);
    addLamp(chunk, s + 15, -1, 0.75);
  });
  if (random() < length / 90) {
    const s = chunk.from + random() * length;
    addFire(chunk, { s, x: 13.6 + random() * 2, y: 0 }, 1.1 + random());
    addSmoke(chunk, { s, x: 16, y: 2 }, 2.4, 26);
  }
  if (random() < 0.3) addSmoke(chunk, { s: chunk.from + random() * length, x: 34 + random() * 30, y: 10 }, 7, 65);
}
