import * as THREE from 'three';
import { paint } from '../geometry.js';
import { addFire, addRubblePile, addSmoke } from './kit.js';
import * as shapes from './kitGeometry.js';

const SAND = ['#d8c8b4', '#c0a890', '#e8d8c0', '#a89080'].map((hex) => new THREE.Color(hex));
const WHITE = new THREE.Color(1, 1, 1);
const colour = new THREE.Color();

const createDune = () => {
  const geometry = new THREE.SphereGeometry(1, 18, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  return paint(geometry, '#7e5a39');
};

export function boulevardKinds({ materials }) {
  const prop = (geometry, perChunk, options) => ({
    geometry,
    perChunk,
    material: materials.prop,
    attributes: { aPower: 1 },
    ...options,
  });
  return {
    palm: { geometry: shapes.palm(), material: materials.palm, perChunk: 14, castShadow: true, reflected: true },
    ruinA: prop(shapes.ruin(4), 4, { castShadow: true, receiveShadow: true }),
    ruinB: prop(shapes.ruin(8), 4, { castShadow: true, receiveShadow: true }),
    dune: prop(createDune(), 14, { receiveShadow: true }),
  };
}

function addPalms(chunk) {
  const { random } = chunk;
  const plant = (s, x) => {
    const size = 0.8 + random() * 0.55;
    const fallen = random() < 0.07 ? (x < 0 ? 0.7 : -0.7) : 0;
    chunk.add('palm', { s, x, yaw: random() * 6, roll: (random() - 0.5) * 0.2 + fallen, sx: size, sy: size, sz: size });
  };
  chunk.every(11, (s) => plant(s + random() * 3, -(10.5 + random() * 2)));
  chunk.every(19, (s) => plant(s + random() * 6, -(16 + random() * 9)));
  chunk.every(27, (s) => plant(s + random() * 5, 10.5 + random()));
}

function addRuins(chunk) {
  const { random } = chunk;
  const ruin = (s, x, scale) => {
    chunk.add(
      random() < 0.5 ? 'ruinA' : 'ruinB',
      { s, x, yaw: Math.floor(random() * 4) * (Math.PI / 2) + (random() - 0.5) * 0.2, sx: scale, sy: scale * (0.7 + random() * 0.8), sz: scale },
      SAND[Math.floor(random() * SAND.length)],
      [1],
    );
  };
  chunk.every(20, (s) => ruin(s + 6, 23 + random() * 5, 0.9 + random() * 0.35));
  chunk.every(30, (s) => addShell(chunk, s + 12, 36 + random() * 16, 8 + random() * 14));
  chunk.every(30, (s) => addShell(chunk, s + 25, 60 + random() * 30, 12 + random() * 22));
}

/** A gutted block with a torn top, sharing the city's facade material. */
function addShell(chunk, s, front, height) {
  if (s >= chunk.to) return;
  const { random } = chunk;
  const width = 11 + random() * 10;
  const pivot = chunk.point(s, front, 0);
  const values = [pivot.x, pivot.z, chunk.yaw(s), s, random() < 0.5 ? 1 : 3, random() * 90, 0, 0];
  colour.setRGB(0.75, 0.5, 0.32);
  chunk.add('tower', { s, x: front + 6, sx: 12, sy: height, sz: width }, colour, values);
  chunk.add(random() < 0.5 ? 'crownA' : 'crownB', { s, x: front + 6, y: height, sx: 12, sy: 2 + random() * 4, sz: width }, colour.setRGB(1.6, 1.1, 0.75), values);
}

function addBeach(chunk) {
  const { random, from, length } = chunk;
  const dune = (x, width, height) =>
    chunk.add('dune', { s: from + random() * length, x, y: 0, yaw: (random() - 0.5) * 0.5, sx: width, sy: height, sz: width * (2 + random()) }, WHITE, [1]);
  for (let i = 0; i < 3; i++) dune(-(17 + random() * 12), 2 + random() * 3, 0.6 + random());
  for (let i = 0; i < 2; i++) dune((random() < 0.5 ? -1 : 1) * (9 + random() * 3), 1.2 + random(), 0.25 + random() * 0.3);
  dune(14 + random() * 4, 2 + random() * 2, 0.8 + random());
  addRubblePile(chunk, from + random() * length, -(27 + random() * 3), 1.6, '#6a5440');
  addRubblePile(chunk, from + random() * length, 14 + random() * 3, 1.5, '#a87c50');
  addRubblePile(chunk, from + random() * length, 9 + random() * 2, 0.4, '#8a6846');
  if (random() < 0.4) {
    const side = random() < 0.5 ? -1 : 1;
    colour.setHSL(random() * 0.1, 0.4, 0.15);
    chunk.add('car', { s: from + random() * length, x: side * 11.5, y: -0.15, yaw: random() * 3, roll: (random() - 0.5) * 0.3 }, colour, [1]);
  }
}

export function buildBoulevard(chunk) {
  const { random, from, length } = chunk;
  addPalms(chunk);
  addRuins(chunk);
  addBeach(chunk);
  chunk.every(45, (s) => {
    chunk.add('lamp', { s, x: 9.6, roll: -random() * 0.3 }, WHITE, [0]);
  });
  if (random() < 0.3) addSmoke(chunk, { s: from + random() * length, x: 35 + random() * 40, y: 3 }, 6, 50);
  if (random() < 0.2) {
    const place = { s: from + random() * length, x: 15 + random() * 4, y: 0 };
    addFire(chunk, place, 1);
    addSmoke(chunk, { ...place, y: 1.5 }, 2, 20);
  }
  if (random() < 0.5) addShell(chunk, from + random() * length, 95 + random() * 70, 30 + random() * 60);
}
