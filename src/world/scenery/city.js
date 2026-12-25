import * as THREE from 'three';
import { createBuilding } from '../buildings/buildingMesh.js';
import { BACK_HOUSES, footprintOf, STREET_BUILDINGS, TOWERS } from '../buildings/buildingPlans.js';
import { UNTOUCHED } from '../buildings/burstMotion.js';
import { burstBetween, BURSTS } from '../buildings/burstPlan.js';
import { wallFittings } from '../buildings/fittings.js';
import { createPlug } from '../buildings/plug.js';
import { BOARD_COUNT, goodsOutside, SHOP_BAYS, shopCode, shopUnits } from '../buildings/shopfronts.js';
import { BAY } from '../buildings/surface.js';
import { clearingEnd } from '../landmarks/landmarkPlan.js';
import { SIGN_ROWS } from '../textures.js';
import { addFire, addGlow, addHeap, addMound, scanned } from './kit.js';
import { WALL_SHAPES } from './scannedShapes.js';
import { awning, cafeTable } from './streetGeometry.js';

/** The shader finds the shops' code in the tens of a building's style. */
const SHOPS = 10;
const STREET_PER_CHUNK = 5;
const HOUSES_PER_CHUNK = 9;
const { steppedStone, balconySlab, notchedFlats } = STREET_BUILDINGS;
const BACK_BLOCKS = { steppedStone, balconySlab, notchedFlats };
const BACKS_PER_CHUNK = 12;
const WIDEST = 24;
/** Left open in front of a building that will burst, so that the player looks straight at the corner that goes. */
const SIDE_STREET = 6;
/** Nothing tips over yet in the first metres of a run. */
const CALM_START = 240;
/** The photo that covers a building's walls, by its layer in the facade stack. */
const STYLE_LAYERS = { glass: 0, stone: 1, ribbon: 2, brick: 3, warehouse: 6 };
const NEON = ['#ff2d78', '#24e0ff', '#ffb428', '#7cff5a', '#ff5030'].map((hex) => new THREE.Color(hex));
const AWNINGS = ['#1c5c58', '#7c1f2b', '#b8801a', '#22406c', '#2c6434', '#a8452a'].map((hex) => new THREE.Color(hex));
const SHOP_LIGHT = new THREE.Color(0.34, 0.24, 0.14);
const FITTINGS = new Map(Object.entries(STREET_BUILDINGS).map(([name, plan]) => [name, wallFittings(plan)]));
const SHOP_UNITS = new Map(Object.entries(STREET_BUILDINGS).map(([name, plan]) => [name, shopUnits(plan)]));
/** What closes the wounds of the buildings whose front will burst. */
const PLUGS = new Map([...new Set(BURSTS.map(({ building }) => building))].map((name) => [name, createPlug(STREET_BUILDINGS[name])]));
const hasWounds = ({ wounds = [], shears = [] }) => wounds.length + shears.length > 0;
const withoutWounds = (plan) => ({ ...plan, wounds: [], shears: [] });
/** Added to the lean of a building that has kept its front, and for every metre from its front to the middle of the road, see fallShader.js. */
const KEPT = 2;
const METRE = 4;
const colour = new THREE.Color();

/** Each street building exists twice, fully modelled for the near chunks and simplified for the rest, and both with its wounds and without them. */
export function cityKinds({ materials, models }) {
  const falling = (geometry, material, perChunk, options = {}) => ({
    geometry,
    material,
    perChunk,
    depthMaterial: materials.facadeDepth,
    attributes: { aFall: 4, aInfo: 4 },
    unbounded: true,
    ...options,
  });
  const onWall = (scan, perChunk, options) => scanned(models, scan, perChunk, {
    material: models.materialFor(scan[0][0], 'falls'),
    depthMaterial: materials.facadeDepth,
    attributes: { aFall: 4, aInfo: 4, aSection: 2 },
    unbounded: true,
    ...options,
  });
  const kinds = {
    airConditioner: onWall(WALL_SHAPES.airConditioner, 60, { nearOnly: true }),
    fireEscape: onWall(WALL_SHAPES.fireEscape, 22, { castShadow: true }),
    sign: falling(new THREE.PlaneGeometry(1, 1), materials.sign, 10, { reflected: true, renderOrder: 2 }),
    awning: falling(awning(false), materials.awning, 8, { castShadow: true }),
    awningTorn: falling(awning(true), materials.awning, 6, { castShadow: true }),
    spill: { geometry: new THREE.PlaneGeometry(11, 5.2).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).translate(0, 0.02, 0), material: materials.spill, perChunk: 14, nearOnly: true, renderOrder: 1 },
    cafeTable: { geometry: cafeTable(), material: materials.prop, perChunk: 27, attributes: { aPower: 1 }, nearOnly: true, castShadow: true, receiveShadow: true },
  };
  const distant = { castShadow: true, receiveShadow: true, reflected: true };
  for (const [name, plan] of Object.entries(STREET_BUILDINGS)) {
    const perChunk = plan.attached ? HOUSES_PER_CHUNK : STREET_PER_CHUNK;
    for (const [kind, spec] of [[name, plan], ...(hasWounds(plan) ? [[`${name}Whole`, withoutWounds(plan)]] : [])]) {
      kinds[kind] = falling(createBuilding(spec, 'near'), materials.facadeNear, perChunk, { nearOnly: true, receiveShadow: true });
      kinds[`${kind}Far`] = falling(createBuilding(spec, 'far'), materials.facadeFar, perChunk, { ...distant, coarse: true });
    }
    if (PLUGS.has(name)) kinds[`${name}Plug`] = falling(PLUGS.get(name).geometry, materials.plug, 2, { ...distant, depthMaterial: materials.plugDepth });
  }
  // What stands behind the street fronts always shows the simple model, near or far.
  for (const [name, plan] of Object.entries({ ...BACK_BLOCKS, ...BACK_HOUSES })) kinds[`${name}Back`] = falling(createBuilding(withoutWounds(plan), 'far'), materials.facadeFar, BACKS_PER_CHUNK, { receiveShadow: true });
  for (const [name, plan] of Object.entries(TOWERS)) {
    const tower = (spec) => falling(createBuilding(spec, 'far'), materials.facadeFar, 4, { castShadow: true, receiveShadow: true });
    kinds[name] = tower(plan);
    kinds[`${name}Whole`] = tower(withoutWounds(plan));
  }
  return kinds;
}

/** Everything sharing a building's fall record topples together. */
function createFall(chunk, s, side, front, { lean = 0, early = 0, isKept = false } = {}) {
  const pivot = chunk.point(s, side * front, 0);
  const record = [pivot.x, pivot.z, chunk.yaw(s), side * Math.max(1, s)];
  return (kind, place, tint, { style = 0, seed = 0, foot = 0, section = 0 } = {}) => {
    chunk.add(kind, place, tint, [...record, style, seed, lean + (isKept ? KEPT : 0) + METRE * Math.round(front), early, foot, section]);
  };
}

export const pick = (random, list) => list[Math.floor(random() * list.length)];
const pickOther = (random, list, previous) => pick(random, list.filter((item) => item !== previous));

function addSigns(chunk, attach, { s, side, front, width, height }, chance) {
  const { random } = chunk;
  if (random() > chance) return;
  const tint = colour.copy(pick(random, NEON)).multiplyScalar(1.9);
  const row = Math.floor(random() * SIGN_ROWS);
  const vertical = random() < 0.4;
  const length = Math.min(width - 2, height * 0.5, 5 + random() * 4);
  const y = 5.4 + random() * 4;
  if (vertical) {
    attach('sign', { s: s - width * 0.4, x: side * (front - 1), y: y + 1, roll: Math.PI / 2, sx: length, sy: 1.2 }, tint, { style: row });
    return;
  }
  attach('sign', { s, x: side * (front - 0.3), y, yaw: -side * Math.PI * 0.5, sx: length, sy: length / 6 }, tint, { style: row });
  addGlow(chunk, { s, x: side * (front - 1), y }, length * 0.45, `#${tint.multiplyScalar(0.3).getHexString()}`, 0.14);
}

/** What stands in front of a shop: light on the paving, the `goods` that suit its trade, and an awning on the wall. */
function dressShop(chunk, attach, on, { x, z }, { isLit, goods }) {
  const { random } = chunk;
  const outside = (kind, out, along, yaw, tint, values) => chunk.add(kind, { on, x: x - out, y: 0.14, z: z + along, yaw }, tint, values);
  if (isLit) outside('spill', 2.6, 0, 0, SHOP_LIGHT);
  if (random() < 0.55) attach(random() < 0.75 ? 'awning' : 'awningTorn', { on, x: x - 0.02, y: 2.6, z, yaw: 0 }, pick(random, AWNINGS));
  const draw = random();
  if (draw >= 0.62) return;
  const isFull = draw < 0.3;
  for (const along of isFull ? [-2.6, 0.4, 2.9] : [-3, 2.2]) {
    // Drawn for every trade, because all that is placed later depends on how many numbers were used.
    const [nudge, turn] = [random(), random()];
    if (goods === 'cafeTable') outside(goods, 1.7 + nudge * 0.4, along, turn * 6, undefined, [0]);
    else if (goods === 'fruit' || (goods === 'crates' && !isFull)) outside(goods, 1, along, turn * 0.6);
  }
}

/** Shops along one side of the street count on from house to house, those across start halfway through the names. */
const firstShop = (s, side) => THREE.MathUtils.euclideanModulo(Math.floor(s / (BAY * SHOP_BAYS)) + (side > 0 ? 0 : BOARD_COUNT / 2), BOARD_COUNT);

/** The whole part of `seed` also picks the name of the first shop. `tints` is a list of colours, or one list per style. */
const lookOf = (plan, random, tints, { shops = 0, names = 0 } = {}) => ({
  style: STYLE_LAYERS[plan.style] + SHOPS * shops,
  seed: names + BOARD_COUNT * Math.floor(random() * 3) + Math.floor(random() * 10) / 10,
  tint: pick(random, tints[plan.style] ?? tints),
});

function placeStreetBuilding(attach, name, place, look, { isKept, bursts }) {
  const kind = isKept && !bursts && hasWounds(STREET_BUILDINGS[name]) ? `${name}Whole` : name;
  attach(kind, place, look.tint, look);
  attach(`${kind}Far`, place, look.tint, look);
  if (bursts) attach(`${name}Plug`, place, look.tint, look);
  for (const { kind, foot, section, ...spot } of FITTINGS.get(name)) attach(kind, { ...spot, on: place }, undefined, { foot, section });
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
 * plan: { front, buildings, tints, signs, litShops, rubble, early, lean, kept, fires, gap }
 */
export function addBuildingRow(chunk, side, plan) {
  const { random } = chunk;
  let s = chunk.from;
  let name = null;
  let planned = burstBetween(chunk.from, chunk.to, side);
  for (;;) {
    const skipTo = clearingEnd(s, Math.min(chunk.to, s + WIDEST), side);
    if (skipTo !== null) {
      fillLot(chunk, side, s, Math.min(skipTo, chunk.to), plan);
      s = skipTo;
    }
    name = chooseBuilding(random, plan.buildings, (planned ? planned.s - SIDE_STREET : chunk.to) - s, name);
    const bursts = !name && planned !== null;
    if (bursts) {
      name = planned.building;
      s = planned.s;
      planned = null;
    }
    if (!name) {
      fillLot(chunk, side, s, chunk.to, plan);
      return;
    }
    const spec = STREET_BUILDINGS[name];
    const size = footprintOf(spec);
    const loose = spec.attached ? 0.12 : 1;
    const front = plan.front + random() * 2 * loose;
    const stretch = 0.92 + random() * 0.2;
    const block = { s: s + size.width / 2, side, front, width: size.width, height: size.height * stretch };
    const isAtStart = block.s < CALM_START;
    const early = random() < plan.early && !isAtStart && !bursts ? 1 : 0;
    const lean = !early && !isAtStart && !bursts && block.height > 30 && random() < (plan.lean ?? 0.05) ? 1 : 0;
    // What is about to break is still whole.
    const isKept = Boolean(early || bursts || (!lean && random() < (plan.kept ?? 0.65)));
    const attach = createFall(chunk, block.s, side, front, { lean, early, isKept });
    const place = { s: block.s, x: side * (front + size.depth / 2), yaw: (side > 0 ? 0 : Math.PI) + (random() - 0.5) * 0.05 * loose, sy: stretch };
    const lit = SHOP_UNITS.get(name).filter(() => random() < plan.litShops).map(({ index }) => index);
    const shops = spec.shops ? shopCode(SHOP_UNITS.get(name), (index) => lit.includes(index)) : 0;
    const names = firstShop(s, side);
    placeStreetBuilding(attach, name, place, lookOf(spec, random, plan.tints, { shops, names }), { isKept, bursts });
    if (!bursts) for (const unit of SHOP_UNITS.get(name)) dressShop(chunk, attach, place, unit, { isLit: lit.includes(unit.index), goods: goodsOutside(names + unit.index) });
    if (!isKept && random() < 0.8) addMound(chunk, block.s + (random() - 0.5) * size.width * 0.7, side * (front - 1.4), 0.9 + random() * 0.5, plan.rubble);
    if (!bursts) addSigns(chunk, attach, block, plan.signs);
    chunk.building({ s: block.s, side, x: side * front, middleX: place.x, height: block.height, stretch, early, isKept, bursts, pieces: PLUGS.get(name)?.pieces, age: UNTOUCHED });
    if (random() < plan.fires && !isKept) addFire(chunk, { s: block.s + (random() - 0.5) * size.width * 0.5, x: side * (front - 0.4), y: 5 + random() * 12 }, 1.3 + random(), block.s);
    s += size.width + (0.6 + plan.gap * random()) * loose;
  }
}

/** Houses on the left that look back along the road over open water, from one distance beside it to another. */
export function addWaterfront(chunk, s, from, to, tints) {
  const { random } = chunk;
  let name = null;
  for (let x = from; x < to; x += 9.7) name = addBackHouse(chunk, -1, { s: s + 6 + random() * 3, x: x + 4.85, yaw: Math.PI / 2 }, tints, name);
}

/** Returns the kind of house, for a neighbour that must not look the same. */
function addBackHouse(chunk, side, { s, x, yaw }, tints, neighbour) {
  const { random } = chunk;
  const name = pickOther(random, Object.keys(BACK_HOUSES), neighbour);
  const look = lookOf(BACK_HOUSES[name], random, tints);
  createFall(chunk, s, side, x)(`${name}Back`, { s, x: side * x, yaw, sy: 0.8 + random() * 0.4 }, look.tint, look);
  return name;
}

/** Roofs and walls of the next street over, seen above and between the houses in front. */
export function addBackStreet(chunk, side, near, tints) {
  const { random } = chunk;
  let name = null;
  for (let s = chunk.from + 5 + random() * 5; s < chunk.to - 4; s += 10 + random() * 8) {
    name = addBackHouse(chunk, side, { s, x: near + random() * 9, yaw: (side > 0 ? Math.PI : 0) + (random() - 0.5) * 0.1 }, tints, name);
  }
}

/** One building behind the street front. */
export function addBackBuilding(chunk, side, near, spread, { tall, tints, scale = 1 }) {
  const { random } = chunk;
  const name = pick(random, Object.keys(tall ? TOWERS : BACK_BLOCKS));
  const spec = (tall ? TOWERS : BACK_BLOCKS)[name];
  const kind = tall ? `${name}${random() < 0.7 ? 'Whole' : ''}` : `${name}Back`;
  const s = chunk.from + random() * chunk.length;
  const front = near + random() * spread;
  const size = scale * (0.85 + random() * 0.4);
  const attach = createFall(chunk, s, side, front);
  const look = lookOf(spec, random, tints);
  const place = { s, x: side * (front + (footprintOf(spec).depth / 2) * size), yaw: Math.floor(random() * 4) * (Math.PI / 2) + (random() - 0.5) * 0.3, sx: size, sy: size * (0.85 + random() * 0.4), sz: size };
  attach(kind, place, look.tint, look);
}
