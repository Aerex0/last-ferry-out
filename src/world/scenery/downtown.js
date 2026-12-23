import * as THREE from 'three';
import { addBackBuilding, addBuildingRow, cityKinds } from './city.js';
import { addDebrisField, addFire, addGlow, addRubblePile, addSmoke } from './kit.js';
import * as shapes from './kitGeometry.js';

const TINTS = ['#dfe6ec', '#f0e6d6', '#c2cdd6', '#e6d6c8', '#d2d2cc'].map((hex) => new THREE.Color(hex));
const WHITE = new THREE.Color(1, 1, 1);
const RUBBLE = '#d8d8d4';

const STREET_WALL = {
  front: 16,
  buildings: ['cornerOffice', 'steppedStone', 'balconySlab', 'brickCourt', 'bowFront', 'shearedTower', 'notchedFlats'],
  tints: TINTS,
  signs: 0.4,
  rubble: RUBBLE,
  early: 0.07,
  fires: 0.09,
  gap: 2.5,
};

export function downtownKinds(assets) {
  const { materials } = assets;
  const prop = (geometry, perChunk, options) => ({
    geometry,
    perChunk,
    material: materials.prop,
    attributes: { aPower: 1 },
    ...options,
  });
  return {
    ...cityKinds(assets),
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

function addStreetFurniture(chunk) {
  const { random } = chunk;
  chunk.every(30, (s) => {
    for (const side of [-1, 1]) addLamp(chunk, s + (side > 0 ? 0 : 15), side, 0.25);
  });
  if (chunk.index % 3 === 0) {
    chunk.every(60, (s) => {
      chunk.add('trafficLight', { s: s + 20, x: 10.9, roll: (random() - 0.5) * 0.25 }, WHITE, [1]);
      addGlow(chunk, { s: s + 20, x: 9, y: 7.9 }, 1.1, '#ff2010', 1);
    });
  }
  addDebrisField(chunk, 13.6, 3, RUBBLE);
  for (const side of [-1, 1]) addRubblePile(chunk, chunk.from + random() * chunk.length, side * (8.9 + random() * 2), 0.6, '#77736b');
  if (random() < 0.6) {
    chunk.add('cable', { s: chunk.from + random() * chunk.length, x: 0, y: 12.5 + random() * 6, roll: (random() - 0.5) * 0.2, sx: 36 }, WHITE, [1]);
  }
}

function addSkyFires(chunk) {
  const { random } = chunk;
  const side = random() < 0.5 ? -1 : 1;
  const s = chunk.from + random() * chunk.length;
  if (random() < 0.45) addSmoke(chunk, { s, x: side * (26 + random() * 24), y: 14 + random() * 25 }, 6 + random() * 5, 60);
  if (random() < 0.35) {
    addFire(chunk, { s, x: -side * (13 + random() * 2), y: 0 }, 0.9 + random() * 0.8);
    addSmoke(chunk, { s, x: -side * 15, y: 1.5 }, 1.8, 16);
  }
}

export function buildDowntown(chunk) {
  const { random, length } = chunk;
  for (const side of [-1, 1]) {
    addBuildingRow(chunk, side, STREET_WALL);
    if (random() < length / 60) addBackBuilding(chunk, side, 36, 12, { tall: false, tints: TINTS });
    addBackBuilding(chunk, side, 52, 24, { tall: true, tints: TINTS });
    if (random() < 0.7) addBackBuilding(chunk, side, 90, 60, { tall: true, tints: TINTS });
  }
  addStreetFurniture(chunk);
  addSkyFires(chunk);
  if (chunk.index % 9 === 4) chunk.add('skywalk', { s: chunk.from + length / 2, x: 0 }, WHITE, [1]);
}
