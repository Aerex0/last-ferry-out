import * as THREE from 'three';
import { lerp, smoothstep } from '../../core/math.js';
import { shopRow } from '../boulevard/beachShops.js';
import { beachBar, buoy, cabinRow, netRack, tetrapod } from '../boulevard/beachThings.js';
import { BEACH, FIRES, LAND, RUBBLE, stretchesIn } from '../boulevard/course.js';
import { fountain, hotel } from '../boulevard/hotel.js';
import { createWallMaterial, paintedWall, WALLS, withPaintedWall } from '../boulevard/paintedWalls.js';
import { petrolStation } from '../boulevard/petrolStation.js';
import { pier } from '../boulevard/pier.js';
import { createDriftMaterial, driftPlace, sandDrift } from '../boulevard/sandDrift.js';
import { createSeaMaterial, seaSlice, SLICE } from '../boulevard/sea.js';
import { wreck, yacht } from '../boulevard/vessels.js';
import { natural, paint } from '../geometry.js';
import { createPropMaterial } from '../materials.js';
import { addBackBuilding, addBackStreet, addBuildingRow } from './city.js';
import { addContact, addDebrisField, addFire, addRubblePile, addSmoke, scanned } from './kit.js';
import { SEASIDE_SHAPES } from './scannedShapes.js';
import { balustrade, driftwood, duneFence, duneGrass } from './seasideGeometry.js';
import { PALM_HEX, SAND_HEX } from './setPieceData.js';
import { isTaken } from './setPieces.js';

const WHITE = new THREE.Color(1, 1, 1);
const PALE_SAND = new THREE.Color(SAND_HEX);
const DUSTY_PALM = new THREE.Color(PALM_HEX);
const LAMP_SPACING = 45;
const PROMENADE_EDGE = 14.8;
/** Landmarks show as pale shapes from the moment they are built: the haze never hides them all. */
const LANDMARK_HAZE = 'mix(0.5, 1.0, smoothstep(280.0, 400.0, fogReach))';

/** A smooth swell of sand that runs out flat; its rim lies under the ground. */
function createDune() {
  const geometry = new THREE.PlaneGeometry(2, 2, 14, 14).rotateX(-Math.PI / 2);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i), position.getZ(i)];
    const ridge = 0.09 * Math.sin(x * 5 + z * 2.3) * Math.max(0, 1 - Math.hypot(x, z));
    position.setY(i, 1.05 * Math.exp(-3.6 * (x * x + z * z)) + ridge - 0.06);
  }
  geometry.computeVertexNormals();
  // Lit like the flat ground where it meets it, so that no edge shows.
  const { normal } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const flat = smoothstep(0.35, 0.85, Math.hypot(position.getX(i), position.getZ(i)));
    normal.setXYZ(i, normal.getX(i) * (1 - flat), lerp(normal.getY(i), 1, flat), normal.getZ(i) * (1 - flat));
  }
  return paint(geometry, natural('sand', 1.05));
}

export function boulevardKinds({ materials, models, uniforms }) {
  const palm = { material: models.materialFor('palmTall', 'sways'), castShadow: true };
  const prop = { material: materials.prop, attributes: { aPower: 1 }, receiveShadow: true };
  const giant = createPropMaterial(uniforms);
  giant.defines = { ...giant.defines, FOG_LIMIT: LANDMARK_HAZE };
  const wall = { material: createWallMaterial(uniforms), attributes: { aPower: 1, aFall: 4, aInfo: 4 }, perChunk: 1, receiveShadow: true, unbounded: true };
  const landmark = (geometry) => ({ geometry, ...prop, material: giant, perChunk: 1, castShadow: true });
  return {
    palmTall: scanned(models, SEASIDE_SHAPES.palmTall, 14, palm),
    palmShort: scanned(models, SEASIDE_SHAPES.palmShort, 10, palm),
    boulders: scanned(models, SEASIDE_SHAPES.boulders, 4, { castShadow: true }),
    rock: scanned(models, SEASIDE_SHAPES.rock, 4, { castShadow: true }),
    dune: { geometry: createDune(), ...prop, perChunk: 14 },
    balustrade: { levels: balustrade(), ...prop, perChunk: 18, castShadow: true },
    duneFence: { geometry: duneFence(), ...prop, perChunk: 8, nearOnly: true },
    duneGrass: { geometry: duneGrass(), ...prop, perChunk: 34, nearOnly: true },
    driftwood: { geometry: driftwood(), ...prop, perChunk: 4, nearOnly: true },
    sea: { geometry: seaSlice(), material: createSeaMaterial(uniforms), attributes: { aAlong: 1 }, perChunk: 6, unbounded: true },
    sandDrift: { geometry: sandDrift(), material: createDriftMaterial(uniforms), attributes: { aHome: 2 }, perChunk: 12, receiveShadow: true, nearOnly: true },
    pier: landmark(pier()),
    yacht: landmark(yacht()),
    wreck: landmark(wreck()),
    buoy: landmark(buoy()),
    petrolStation: landmark(petrolStation()),
    hotel: landmark(hotel()),
    fountain: { geometry: fountain(), ...prop, perChunk: 1, castShadow: true },
    shopRow0: { geometry: shopRow(0), ...prop, perChunk: 1, castShadow: true },
    shopRow1: { geometry: shopRow(1), ...prop, perChunk: 1, castShadow: true },
    ...Object.fromEntries(Object.keys(WALLS).map((name) => [`${name}Wall`, { geometry: paintedWall(name), ...wall }])),
    cabinRow: { geometry: cabinRow(), ...prop, perChunk: 1, castShadow: true },
    beachBar: { geometry: beachBar(), ...prop, perChunk: 1, castShadow: true },
    netRack: { geometry: netRack(), ...prop, perChunk: 3, castShadow: true, nearOnly: true },
    tetrapod: { geometry: tetrapod(), ...prop, perChunk: 30, castShadow: true },
  };
}

/** `x` is where the palm stands; those by the road are tall and lean away from it, so no frond hangs into the camera's path. */
function plantPalm(chunk, s, x) {
  const { random } = chunk;
  const byRoad = Math.abs(x) < 16;
  if (isTaken(chunk, s, Math.sign(x), 7)) return;
  const size = (byRoad ? 0.95 : 0.8) + random() * 0.25;
  const fallen = !byRoad && random() < 0.12 ? 1.1 : 0;
  // The half turn on the left side mirrors the roll too.
  const yaw = (x > 0 ? 0 : Math.PI) + (random() - 0.5) * 0.7;
  chunk.add(byRoad || random() < 0.4 ? 'palmTall' : 'palmShort', { s, x, yaw, roll: -(0.02 + random() * 0.1 + fallen), sx: size, sy: size * (0.9 + random() * 0.25), sz: size }, DUSTY_PALM);
  addContact(chunk, s, x, 0.9, 0.9);
}

/** The stone railing between the promenade and the beach: gaps, toppled stretches and sand up to its knees. */
function addPromenade(chunk, railing) {
  const { random } = chunk;
  chunk.every(6, (start) => {
    const s = start + 3;
    const fate = random();
    if (fate > railing || isTaken(chunk, s, -1, 9)) return;
    const isToppled = fate > railing * 0.85;
    const place = { s, x: -PROMENADE_EDGE, y: isToppled ? 0.35 : 0.1 - random() * 0.3, yaw: (random() - 0.5) * (isToppled ? 0.3 : 0.03), roll: isToppled ? 1.4 : (random() - 0.5) * 0.08, pitch: (random() - 0.5) * 0.03 };
    chunk.add('balustrade', place, WHITE, [0]);
  });
  const s = chunk.from + random() * chunk.length;
  if (isTaken(chunk, s, -1, 9)) return;
  const bench = { s, x: -10.8, y: 0.14, yaw: (random() - 0.5) * 0.3 };
  chunk.add(random() < 0.6 ? 'bench' : 'bins', bench);
  addContact(chunk, bench.s, bench.x, 0.8, 1.5, bench.yaw);
}

function addDuneFences(chunk) {
  const { random } = chunk;
  const x = -(18.5 + random() * 3);
  const slant = (random() - 0.5) * 0.5;
  const start = chunk.from + random() * 20;
  for (let i = 0; i < 3 + random() * 3; i++) {
    const s = start + i * 5.9;
    if (s > chunk.to || isTaken(chunk, s, -1, 14)) continue;
    chunk.add('duneFence', { s, x: x + Math.sin(slant) * i * 5.9, y: -0.1 - random() * 0.35, yaw: -slant, roll: (random() - 0.4) * 0.5 }, WHITE, [0]);
  }
}

/** Tufts of grass, close together on the ridges and scattered between them. */
function addGrass(chunk) {
  const { random } = chunk;
  chunk.every(11, (start) => {
    const [middleS, middleX] = [start + random() * 8, 17 + random() * 9];
    for (let i = 0; i < 5; i++) {
      const [s, x, size] = [middleS + (random() - 0.5) * 7, middleX + (random() - 0.5) * 6, 0.7 + random() * 0.7];
      chunk.add('duneGrass', { s, x: -x, y: 0.05 + random() * 0.25, yaw: random() * 6, sx: size, sy: size * (0.8 + random() * 0.5), sz: size }, WHITE, [0]);
    }
  });
}

function addDune(chunk, x, width, height) {
  const { random } = chunk;
  const place = { s: chunk.from + random() * chunk.length, x, y: Math.abs(x) < 12 ? 0.14 : 0, yaw: (random() - 0.5) * 0.5, sx: width, sy: height, sz: width * (1.6 + random()) };
  chunk.add('dune', place, PALE_SAND, [1]);
}

function addBeach(chunk, { palms, grove, railing, dunes, isWild }) {
  const { random, from, length } = chunk;
  if (palms) chunk.every(palms, (s) => plantPalm(chunk, s + random() * 3, -(12 + random() * 1.4)));
  if (grove) chunk.every(grove, (s) => plantPalm(chunk, s + random() * 6, -(17 + random() * 9)));
  if (railing) addPromenade(chunk, railing);
  if (isWild) {
    addDuneFences(chunk);
    addGrass(chunk);
  }
  for (let along = random() * 15; along < length; along += 15) addDune(chunk, -(19 + random() * 11), 5 + random() * 4, (0.6 + random() * 0.9) * dunes);
  for (let along = random() * 24; along < length; along += 24) addDune(chunk, -(PROMENADE_EDGE + random()), 2.6 + random() * 1.4, (0.4 + random() * 0.4) * dunes);
  if (random() * 60 > length) return;
  addDune(chunk, -(11.6 + random()), 2.6 + random(), 0.35 + random() * 0.35);
  for (const kind of ['boulders', 'rock']) {
    const place = { s: from + random() * length, x: -(15 + random() * 12), yaw: random() * 6 };
    chunk.add(kind, place);
    addContact(chunk, place.s, place.x, 1.8, 1.8);
  }
  addRubblePile(chunk, from + random() * length, -(27 + random() * 3), 1.6, '#8a7050');
  chunk.add('driftwood', { s: from + random() * length, x: -(21 + random() * 8), yaw: random() * 6, roll: (random() - 0.5) * 0.3 }, WHITE, [0]);
}

function addLand(chunk, { row, palms, back, advert }) {
  const { random } = chunk;
  const besideLamp = (s) => Math.abs(s - Math.round(s / LAMP_SPACING) * LAMP_SPACING) < 4;
  if (row) addBuildingRow(advert ? withPaintedWall(chunk, advert) : chunk, 1, row);
  if (palms) {
    chunk.every(palms, (start) => {
      const s = start + random() * 5;
      if (!besideLamp(s)) plantPalm(chunk, s, 12 + random() * 1.4);
    });
  }
  if (back) addBackStreet(chunk, 1, back, row?.tints ?? LAND[0].row.tints);
  if (random() * 60 > chunk.length) return;
  addDune(chunk, 11.6 + random(), 2.6 + random(), 0.35 + random() * 0.35);
  addDune(chunk, 17 + random() * 3, 4 + random() * 3, 0.8 + random() * 0.7);
}

function addSea(chunk) {
  chunk.every(SLICE, (start) => {
    const s = start + SLICE / 2;
    chunk.add('sea', { s, x: 0 }, WHITE, [s]);
  });
}

/** Sand that the wind has blown over the kerbs. */
function addDrifts(chunk) {
  const { random } = chunk;
  for (const side of [-1, 1]) {
    for (let s = chunk.from + random() * 6; s < chunk.to; s += 9 + random() * 9) {
      const place = driftPlace(s, side, 0.55 + random() * 0.5, 0.6 + random() * 0.9);
      chunk.add('sandDrift', place, WHITE, [place.x, s]);
    }
  }
}

function addFires(chunk) {
  for (const { at, x, flames, smoke, rise } of FIRES) {
    const s = chunk.legStart + at;
    if (s < chunk.from || s >= chunk.to) continue;
    if (flames) addFire(chunk, { s, x, y: 0 }, flames);
    addSmoke(chunk, { s, x, y: 1.5 + flames }, smoke, rise);
  }
}

export function buildBoulevard(chunk) {
  const { random } = chunk;
  addSea(chunk);
  addDrifts(chunk);
  for (const [stretch, part] of stretchesIn(BEACH, chunk)) addBeach(part, stretch);
  for (const [stretch, part] of stretchesIn(LAND, chunk)) addLand(part, stretch);
  addBackBuilding(chunk, 1, 85, 60, { tall: true, tints: LAND.at(-1).row.tints });
  addDebrisField(chunk, 14, 2, RUBBLE);
  chunk.every(LAMP_SPACING, (s) => chunk.add('lamp', { s, x: 10.4, roll: -random() * 0.4 }, WHITE, [0]));
  addFires(chunk);
}
