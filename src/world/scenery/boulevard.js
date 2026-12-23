import * as THREE from 'three';
import { paint } from '../geometry.js';
import { addBackBuilding, addBuildingRow } from './city.js';
import { addDebrisField, addFire, addRubblePile, addSmoke } from './kit.js';
import * as shapes from './kitGeometry.js';

const TINTS = ['#ecd2ac', '#dcb890', '#f0dcc0', '#c8a888'].map((hex) => new THREE.Color(hex));
const WHITE = new THREE.Color(1, 1, 1);
const RUBBLE = '#d8b48c';

const SEAFRONT = {
  front: 19,
  buildings: ['villa', 'seafrontHotel', 'seafrontHotel', 'bowFront', 'villa', 'balconySlab'],
  tints: TINTS,
  signs: 0,
  rubble: RUBBLE,
  early: 0.08,
  fires: 0.05,
  gap: 9,
};

const createDune = () => {
  const geometry = new THREE.SphereGeometry(1, 18, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  return paint(geometry, '#ffffff');
};

export function boulevardKinds({ materials }) {
  return {
    palm: { geometry: shapes.palm(), material: materials.palm, perChunk: 16, castShadow: true },
    dune: { geometry: createDune(), material: materials.sand, attributes: { aPower: 1 }, perChunk: 12, receiveShadow: true },
  };
}

function addPalms(chunk) {
  const { random } = chunk;
  // Palms by the road are tall and lean away from it, so no frond hangs into the camera's path.
  // The half turn on the left side mirrors the roll too.
  const plant = (s, x) => {
    const size = (Math.abs(x) < 16 ? 1.25 : 0.95) + random() * 0.35;
    const fallen = Math.abs(x) > 15 && random() < 0.12 ? 1.1 : 0;
    chunk.add('palm', { s, x, yaw: x > 0 ? 0 : Math.PI, roll: -(0.02 + random() * 0.12 + fallen), sx: size, sy: size * (0.9 + random() * 0.3), sz: size });
  };
  chunk.every(12, (s) => plant(s + random() * 3, -(12 + random() * 1.4)));
  chunk.every(24, (s) => plant(s + random() * 6, -(17 + random() * 9)));
  chunk.every(17, (s) => plant(s + random() * 5, 12 + random() * 1.4));
}

function addBeach(chunk) {
  const { random, from, length } = chunk;
  const dune = (x, width, height) =>
    chunk.add('dune', { s: from + random() * length, x, y: 0, yaw: (random() - 0.5) * 0.5, sx: width, sy: height, sz: width * (2 + random()) }, WHITE, [1]);
  for (let i = 0; i < 3; i++) dune(-(17 + random() * 11), 2 + random() * 3, 0.6 + random());
  for (const side of [-1, 1]) dune(side * (11 + random() * 2), 1.4 + random(), 0.3 + random() * 0.35);
  dune(15 + random() * 3, 2 + random() * 2, 0.8 + random());
  addRubblePile(chunk, from + random() * length, -(27 + random() * 3), 1.6, '#8a7050');
}

export function buildBoulevard(chunk) {
  const { random, from, length } = chunk;
  addPalms(chunk);
  addBuildingRow(chunk, 1, SEAFRONT);
  addBackBuilding(chunk, 1, 44, 22, { tall: false, tints: TINTS });
  addBackBuilding(chunk, 1, 85, 60, { tall: true, tints: TINTS });
  addBeach(chunk);
  addDebrisField(chunk, 14, 2, RUBBLE);
  chunk.every(45, (s) => chunk.add('lamp', { s, x: 10.4, roll: -random() * 0.4 }, WHITE, [0]));
  if (random() < 0.45) addSmoke(chunk, { s: from + random() * length, x: 35 + random() * 40, y: 6 }, 7, 60);
  if (random() < 0.25) {
    const place = { s: from + random() * length, x: 15 + random() * 3, y: 0 };
    addFire(chunk, place, 1.2);
    addSmoke(chunk, { ...place, y: 1.5 }, 2, 22);
  }
}
