import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { footprintOf, STREET_BUILDINGS } from '../buildings/buildingPlans.js';
import { projectFallen } from '../buildings/fallShader.js';
import { FLOOR } from '../buildings/surface.js';
import { box, merge, paint } from '../geometry.js';
import { createPropMaterial } from '../materials.js';
import { ADVERTS, patch } from './adverts.js';
import { beam, board, bothSides, ready, repeat, turned } from './parts.js';

const BRICK = { hex: '#a97860', photo: 'brick' };
const COPING = { hex: '#cdbb9c', photo: 'concrete' };
const IRON = { hex: '#3c3531', photo: 'rust' };
const TOPMOST_COAT = 7;
const PARAPET = 0.45;
/** A wall stands so far before the side of its building that balconies and cornices disappear in it. */
const [OUT, THICKNESS] = [1.2, 1.6];
/** What each advertisement is painted on. */
export const WALLS = {
  pier: { building: 'house', seed: 5 },
  hotel: { building: 'house', seed: 11 },
  sardines: { building: 'factory', seed: 23 },
};

/** Stones that cover the top of a wall from one point of its outline to the next. */
function coping([x0, y0], [x1, y1]) {
  const stones = new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0) + 0.3, 0.18, THICKNESS + 0.24);
  return paint(stones.rotateZ(Math.atan2(y1 - y0, x1 - x0)).translate((x0 + x1) / 2, (y0 + y1) / 2 + 0.05, -THICKNESS / 2), COPING);
}

const chimney = (x, y, height) => [
  box(1.5, height, 0.8, x, y + height / 2, -0.6, BRICK), box(1.7, 0.18, 1, x, y + height, -0.6, COPING),
  ...[-0.4, 0.4].map((along) => turned([[0.17, 0], [0.13, 0.6]], 8, { hex: '#9a5a40' }).translate(x + along, y + height + 0.05, -0.6)),
];

/** A blind wall of brick with a parapet, as deep as the building it belongs to. */
function fireWall(building) {
  const { tiers: [{ depth, floors, roof }] } = STREET_BUILDINGS[building];
  const rise = roof.find(({ kind }) => kind === 'eavesRoof')?.rise ?? 0;
  const eaves = floors * FLOOR + PARAPET;
  const half = depth / 2 + 0.2;
  const top = [[half, eaves], ...(rise ? [[0, eaves + rise]] : []), [-half, eaves]];
  const anchors = repeat(4, (i) => bothSides((side) => {
    const [x, y] = [(i - 1.5) * (depth / 4), eaves - 0.9];
    return beam([x - 0.24, y - 0.24 * side, 0.02], [x + 0.24, y + 0.24 * side, 0.02], 0.07, IRON);
  }));
  return [
    board([[-half, -0.5], [half, -0.5], ...top], THICKNESS, BRICK), ...top.slice(1).map((point, i) => coping(top[i], point)), ...anchors,
    ...(rise ? chimney(0.4, eaves + rise - 0.7, 2.1) : [-6, 1, 5].flatMap((x, i) => chimney(x, eaves - 0.4, 1.7 + i * 0.4))),
  ];
}

/** Bare brick where the paint has come off, mostly low down. */
const bald = (random, { width, height }) => repeat(Math.round((width * height) / 11), () => {
  const [x, y, size] = [(random() - 0.5) * width, 0.9 + random() ** 1.8 * (height - 3), 0.15 + random() ** 3 * 0.9];
  const [lean, stretch] = [random() * 6, 0.8 + random() * 0.9];
  const rim = repeat(15, (i) => {
    const angle = (i / 15) * Math.PI * 2;
    const reach = size * (0.72 + 0.22 * Math.sin(angle * 3 + lean) + random() * 0.24);
    return [[THREE.MathUtils.clamp(x + Math.cos(angle) * reach, -width / 2, width / 2), y + Math.sin(angle) * reach * stretch]];
  });
  return patch(rim, BRICK, TOPMOST_COAT);
});

/** The side wall of a building with an advertisement on it: it faces +z, stands on y 0 and is centred on x 0. */
export function paintedWall(name) {
  const { building, seed } = WALLS[name];
  const { depth, floors } = STREET_BUILDINGS[building].tiers[0];
  const field = { width: depth - 0.6, height: floors * FLOOR };
  return ready(merge([...fireWall(building), ...ADVERTS[name](), ...bald(createRandom(seed), field)]));
}

/** A wall comes down with its house. */
export function createWallMaterial(uniforms) {
  const material = createPropMaterial(uniforms);
  const paintOver = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    paintOver(shader, renderer);
    projectFallen(shader);
  };
  material.customProgramCacheKey = () => 'paintedWall';
  return material;
}

/** Stands on the near side of `building`, one that is still whole, and falls with it; see chunk.building and fallShader.js. */
function addWall(chunk, name, { s, side, x, middleX, stretch }) {
  const pivot = chunk.point(s, x, 0);
  const fall = [pivot.x, pivot.z, chunk.yaw(s), side * Math.max(1, s), 0, 0, 4 * Math.round(Math.abs(x)), 0];
  chunk.add(`${name}Wall`, { s: chunk.from - OUT, x: middleX, sy: stretch }, undefined, [0, ...fall]);
}

/** A chunk whose first building gets a painted wall on its near side, where nothing else may hang. */
export function withPaintedWall(chunk, name) {
  const nearSide = 0.3 - footprintOf(STREET_BUILDINGS[WALLS[name].building]).width / 2;
  return {
    ...chunk,
    add: (kind, place, ...rest) => {
      if (!place.on || place.z > nearSide) chunk.add(kind, place, ...rest);
    },
    building: (building) => {
      chunk.building(building);
      addWall(chunk, name, building);
    },
  };
}
