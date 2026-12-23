import { createRandom } from '../../src/core/math.js';
import { SURFACES } from './catalogue.mjs';
import { openGltf, partsOf } from './gltf.mjs';
import { decode, grade } from './image.mjs';
import { saveMaps } from './surfaces.mjs';
import { loadOrm, openTextureSet } from './textureSets.mjs';
import { createImageMaterial, createMaps, createPlainMaterial, createWallView, fit, occlusion, panel, sampleImage, storeView } from './wallView.mjs';

const BAY = 3.2;
const FLOOR = 3.5;
const CELLS = 4;
const PIXELS = 512;

const KITS = {
  apartments: 'modular_urban_apartments_facade',
  factory: 'modular_factory_facade',
};

/** Rectangle inside a kit part that has to land on the opening in the wall: [x0, y0, x1, y1] in metres. */
const WINDOWS = {
  sashPair: { kit: 'apartments', part: 'window_centered_large_02', frame: [-2.43, 0.47, -0.57, 2.14] },
  steelSmall: { kit: 'factory', part: 'window_centered_small_01', frame: [-1.85, 0.71, -1.15, 2.21] },
  steelGrid: { kit: 'factory', part: 'window_tall_large_02', frame: [-2.5, 0.72, -0.5, 2.26] },
  panelDoors: { kit: 'apartments', part: 'door_centered_large_01', frame: [-2.36, 0, -0.64, 2.36] },
  steelDoors: { kit: 'factory', part: 'door_centered_large_01', frame: [-2.3, 0, -0.7, 2.21] },
  steelDoor: { kit: 'factory', part: 'door_centered_small_01', frame: [-2.03, 0, -0.97, 2.21] },
};
/** Kits build their walls from modules of three by three metres. */
const MODULE = [-3, 0, 0, 3];
const WHOLE_BAY = [0, 0, BAY, FLOOR];

const UNUSED = /trim_02$|plaster$/;
const DARKNESS = createPlainMaterial({ colour: [0.01, 0.01, 0.01], rough: 1 });
/** Where the apartments kit keeps a large pane with dust in its corners: [u0, v0, u1, v1]. */
const DUSTY_PANE = [0.4251, 0.6637, 0.4971, 0.7396];

async function loadKits() {
  const kits = {};
  for (const [kit, id] of Object.entries(KITS)) {
    const document = await openGltf(id, '2k');
    const materials = {};
    for (const material of document.getRoot().listMaterials()) {
      const maps = [material.getBaseColorTexture(), material.getNormalTexture(), material.getMetallicRoughnessTexture()];
      if (UNUSED.test(material.getName())) continue;
      const [colour, normal, orm] = await Promise.all(maps.map((texture) => decode(Buffer.from(texture.getImage()), [2048, 2048])));
      const name = material.getName();
      const isGlass = name.endsWith('glass');
      materials[name] = createImageMaterial({ colour, normal, orm }, { glass: isGlass ? 1 : 0, wall: name.endsWith('brick') ? 1 : 0, tint: isGlass ? [0.6, 0.65, 0.7] : [1, 1, 1] });
    }
    kits[kit] = { parts: (name) => partsOf(document, name), materials };
  }
  return kits;
}

/** One of the game's own surfaces, repeated so often that opposite edges of a bay always match. */
async function loadSurface(name) {
  const { from, metres, ...colouring } = SURFACES[name];
  const set = openTextureSet(from, '1K');
  const size = [1024, 1024];
  const [colour, normal, orm] = await Promise.all([set.load('colour', size), set.load('normal', size), loadOrm(set, size, { height: false })]);
  const maps = { colour: grade(colour, colouring), normal, orm };
  const repeat = (length) => length / Math.max(1, Math.round(length / metres));
  return (options) => createImageMaterial(maps, { tile: [repeat(BAY), repeat(FLOOR)], ...options });
}

async function loadMaterials() {
  const names = ['brick', 'stone', 'concrete', 'plaster', 'metal', 'shutter', 'shutterRusted', 'planks', 'lining'];
  const [kits, ...surfaces] = await Promise.all([loadKits(), ...names.map(loadSurface)]);
  const leaks = openTextureSet('ambientcg/Leaking001', '1K');
  return { kits, stain: await leaks.load('opacity', [1024, 1024]), ...Object.fromEntries(names.map((name, i) => [name, surfaces[i]])) };
}

const PAINTS = [[0.15, 0.05, 0.038], [0.042, 0.078, 0.086], [0.055, 0.076, 0.048], [0.17, 0.118, 0.06], [0.05, 0.055, 0.062], [0.26, 0.24, 0.2], [0.032, 0.032, 0.034], [0.09, 0.07, 0.055]];
const times = (colour, factor) => colour.map((value) => value * factor);

/** Everything that can stand in a bay, drawn through `add(geometry, material)`. */
function createBuilder(add, materials, random) {
  const { kits } = materials;
  const pick = (list) => list[Math.floor(random() * list.length)];
  const between = (low, high) => low + random() * (high - low);
  const paint = () => times(pick(PAINTS), between(1.1, 2));

  const kitPart = (kit, part, from, to, depth = 0) => {
    for (const { material, ...geometry } of kits[kit].parts(part)) add(fit(geometry, from, to, depth), kits[kit].materials[material]);
  };
  const window = (name, to, depth) => kitPart(WINDOWS[name].kit, WINDOWS[name].part, WINDOWS[name].frame, to, depth);

  const wallAround = (openings, material) => {
    const [, low, , high] = openings[0];
    add(panel([0, 0, BAY, low], 0), material);
    add(panel([0, high, BAY, FLOOR], 0), material);
    let cursor = 0;
    for (const [x0, , x1] of openings) {
      add(panel([cursor, low, x0, high], 0), material);
      cursor = x1;
    }
    add(panel([cursor, low, BAY, high], 0), material);
  };

  const shutter = ([x0, y0, x1, y1], depth, closed = 1) => {
    const tint = pick([[1, 1, 1], [0.62, 0.68, 0.72], [0.35, 0.5, 0.55], [0.7, 0.62, 0.5]]);
    const slats = random() < 0.12 ? materials.shutterRusted() : materials.shutter({ tint: times(tint, between(0.5, 0.95)) });
    const bottom = y1 - (y1 - y0) * closed;
    const steel = materials.metal({ tint: [0.4, 0.42, 0.44] });
    add(panel([x0, bottom, x1, y1], depth), slats);
    add(panel([x0, bottom, x1, bottom + 0.07], depth + 0.03, 0.01), steel);
    for (const left of [x0, x1 - 0.06]) add(panel([left, y0, left + 0.06, y1], depth + 0.05, 0.01), steel);
  };

  const boards = ([x0, y0, x1, y1], depth) => {
    add(panel([x0, y0, x1, y1], depth - 0.12), DARKNESS);
    for (let y = y0 + 0.01; y < y1 - 0.1; y += 0.235) {
      if (random() < 0.08) continue;
      const lift = between(-0.02, 0.03);
      const wood = materials.planks({ tile: [2.1, 2], tint: times([1.1, 1, 0.88], between(0.35, 1.15)) });
      const board = panel([y + lift, x0 + between(-0.06, 0.02), Math.min(y1, y + 0.21) + lift, x1 + between(-0.02, 0.06)], depth + between(0, 0.03), 0.006);
      add(turn(board), wood);
    }
  };

  const glass = (rect, depth) => {
    const [u0, v0, u1, v1] = DUSTY_PANE;
    const [left, right] = random() < 0.5 ? [u0, u1] : [u1, u0];
    add({ ...panel(rect, depth), uv: [left, v1, right, v1, right, v0, left, v0] }, kits.apartments.materials[`${KITS.apartments}_glass`]);
  };

  const frame = ([x0, y0, x1, y1], depth, bars, material, width = 0.055) => {
    const posts = [x0, ...bars.map((share) => x0 + (x1 - x0) * share - width / 2), x1 - width];
    posts.forEach((left, i) => {
      add(panel([left, y0, left + width, y1], depth, 0.008), material);
      if (i > 0) glass([posts[i - 1] + width, y0, left, y1], depth - 0.05);
    });
    for (const low of [y0, y1 - width]) add(panel([x0, low, x1, low + width], depth + 0.004, 0.008), material);
  };

  return { pick, between, paint, random, materials, kitPart, window, wallAround, shutter, boards, glass, frame, add, rect: panel };
}

/** Swaps x and y of a panel while its texture stays put, so that wood grain runs along a horizontal board. */
function turn({ position, normal, uv, indices }) {
  const swap = (values, size) => values.map((_, i) => values[i % size === 0 ? i + 1 : i % size === 1 ? i - 1 : i]);
  return { position: swap(position, 3), normal: swap(normal, 3), uv, indices };
}

const toRect = ([s0, s1, t0, t1]) => [s0 * BAY, t0 * FLOOR, s1 * BAY, t1 * FLOOR];

/** A wall whose bays only differ in what happened to their windows. */
const windowWall = (wall, style, reach) => (build, openings, cell) => {
  const rects = openings.map(toRect);
  build.wallAround(rects, build.materials[wall]({ wall: 1 }));
  for (const rect of rects) {
    build.window(style, rect);
    const fate = build.random();
    if (cell % 5 === 2 && fate < 0.75) build.shutter(rect, reach - 0.08, build.between(0.35, 1));
    if (cell % 8 === 5) build.boards(rect, reach);
  }
};

function ribbonWall(build, openings, cell) {
  const { concrete, metal } = build.materials;
  const [rect] = openings.map(toRect);
  const [x0, y0, x1, y1] = rect;
  build.wallAround([rect], concrete({ wall: 1 }));
  build.add(build.rect([0, y0 - 0.16, BAY, y0], 0.07, 0.012), concrete({ tint: [1.1, 1.1, 1.1] }));
  const steel = metal({ tint: [0.17, 0.18, 0.19] });
  for (let i = 0; i < 3; i++) {
    const width = (x1 - x0) / 3;
    const unit = [x0 + i * width, y0, x0 + (i + 1) * width, y1];
    build.frame(unit, -0.06, [], steel, 0.06);
    if (i !== 1) build.frame([unit[0] + 0.05, y1 - 0.5, unit[2] - 0.05, y1 - 0.04], -0.03, [], steel, 0.045);
    if (cell % 6 === 3 && i === cell % 3) build.boards(unit, 0);
  }
}

function curtainWall(build) {
  const { metal } = build.materials;
  const frame = metal({ tint: [0.3, 0.33, 0.36] });
  const sill = 0.95;
  for (const left of [0, BAY / 2]) build.glass([left, sill, left + BAY / 2, FLOOR], -0.06);
  const enamel = createPlainMaterial({ colour: times([0.05, 0.062, 0.07], build.between(0.85, 1.2)), rough: 0.18, glass: 0.55 });
  for (let i = 0; i < 2; i++) build.add(build.rect([(i * BAY) / 2, 0.05, ((i + 1) * BAY) / 2, sill], -0.05), enamel);
  for (const x of [-0.035, BAY / 2 - 0.035, BAY - 0.035]) build.add(build.rect([x, 0, x + 0.07, FLOOR], 0.05, 0.012), frame);
  for (const y of [-0.03, sill - 0.03, FLOOR - 0.03]) build.add(build.rect([0, y, BAY, y + 0.06], 0.02, 0.012), frame);
  if (build.random() < 0.3) {
    const left = build.pick([0.035, BAY / 2 + 0.035]);
    build.frame([left, 2.5, left + BAY / 2 - 0.07, FLOOR - 0.03], 0.01, [], frame, 0.05);
  }
}

/** Tall arched windows of a brick warehouse, straight from the kit's own modules. */
function warehouseWall(build, openings, cell) {
  build.kitPart('factory', 'wall_window_tall_large_05', MODULE, WHOLE_BAY);
  build.kitPart('factory', cell % 7 === 3 ? 'window_tall_large_010' : 'window_tall_large_05', MODULE, WHOLE_BAY);
  if (cell % 7 === 3) build.add(build.rect(toRect([0.15, 0.85, 0.24, 0.9]), -0.2), build.materials.brick({ tint: [0.8, 0.8, 0.8] }));
}

const SHOPFRONTS = {
  display(build, [x0, y0, x1, y1]) {
    const steel = build.materials.metal({ tint: build.pick([[0.1, 0.11, 0.12], [0.55, 0.55, 0.53], [0.16, 0.09, 0.05], [0.07, 0.13, 0.11]]) });
    const isLeft = build.random() < 0.5;
    const door = isLeft ? [x0, 0.06, x0 + 0.95, y1] : [x1 - 0.95, 0.06, x1, y1];
    const glass = isLeft ? [x0 + 0.95, y0 + 0.2, x1, y1] : [x0, y0 + 0.2, x1 - 0.95, y1];
    build.frame(glass, -0.05, build.random() < 0.5 ? [0.5] : [0.33, 0.67], steel, 0.06);
    build.frame([door[0], 2.15, door[2], door[3]], -0.1, [], steel, 0.06);
    build.frame([door[0], door[1], door[2], 2.15], -0.12, [], steel, 0.09);
    build.add(build.rect([door[0], 0.06, door[2], 0.4], -0.11, 0.01), steel);
    const handle = isLeft ? door[2] - 0.16 : door[0] + 0.12;
    build.add(build.rect([handle, 0.9, handle + 0.035, 1.3], -0.03, 0.01), build.materials.metal({ tint: [1.2, 1.1, 0.9] }));
    build.add(build.rect([glass[0], 0.06, glass[2], glass[1]], -0.02, 0.02), build.materials[build.pick(['lining', 'metal', 'stone'])]({ tint: times(build.paint(), 1.8) }));
    for (let i = 0; i < 3; i++) {
      if (build.random() < 0.6) continue;
      const [left, top] = [build.between(glass[0] + 0.1, glass[2] - 0.9), build.between(1.5, 2.2)];
      const paper = build.materials.plaster({ tint: times([1, 0.92, 0.78], build.between(0.35, 0.7)), glass: 0.3 });
      build.add(build.rect([left, top - build.between(0.5, 0.8), left + build.between(0.4, 0.75), top], -0.095), paper);
    }
  },
  shuttered(build, [x0, , x1, y1]) {
    build.shutter([x0, 0.04, x1, y1], -0.12);
  },
  halfShut(build, rect) {
    SHOPFRONTS.display(build, rect);
    build.shutter([rect[0], 0.04, rect[2], rect[3]], 0, build.between(0.25, 0.6));
  },
  boarded(build, [x0, , x1, y1]) {
    build.boards([x0, 0.08, x1, y1], 0);
  },
  grid(build, [x0, y0, x1, y1]) {
    build.window('steelGrid', [x0, y0 + 0.2, x1, y1]);
    build.add(build.rect([x0, 0.04, x1, y0 + 0.2], -0.03, 0.02), build.materials.brick({ tint: [0.8, 0.8, 0.8] }));
  },
  doors(build, [x0, y0, x1, y1]) {
    const name = build.pick(['panelDoors', 'steelDoors']);
    const middle = (x0 + x1) / 2;
    build.window(name, [middle - 0.75, 0.04, middle + 0.75, y1 - (name === 'panelDoors' ? 0.45 : 0.2)], 0);
    const steel = build.materials.metal({ tint: [0.13, 0.13, 0.13] });
    for (const [left, right] of [[x0, middle - 0.88], [middle + 0.88, x1]]) {
      build.frame([left, y0 + 0.2, right, y1], -0.05, [], steel);
      build.add(build.rect([left, 0.04, right, y0 + 0.2], -0.06, 0.02), build.materials.stone({ tint: [0.6, 0.6, 0.6] }));
    }
  },
  bricked(build, [x0, , x1, y1]) {
    build.add(build.rect([x0, 0.04, x1, y1], -0.09), build.materials.brick({ tint: [0.9, 0.9, 0.9] }));
    build.window('steelDoor', [x0 + 0.3, 0.04, x0 + 1.25, 2.1], 0.14);
  },
};
const SHOP_ORDER = ['display', 'shuttered', 'display', 'boarded', 'grid', 'display', 'halfShut', 'doors', 'display', 'shuttered', 'doors', 'display', 'bricked', 'halfShut', 'display', 'grid'];

function shop(build, openings, cell) {
  const { concrete, stone, plaster, metal, planks } = build.materials;
  const [rect] = openings.map(toRect);
  const [x0, , x1, y1] = rect;
  const wall = build.pick([concrete, stone, plaster])({ tint: times([1, 0.97, 0.92], build.between(0.5, 0.85)) });
  for (const side of [[0, 0, x0, FLOOR], [x1, 0, BAY, FLOOR], [x0, y1, x1, FLOOR]]) build.add(build.rect(side, 0), wall);
  build.add(build.rect([x0, 0, x1, y1], -0.3), wall);
  build.add(build.rect([x0, 0, x1, 0.06], 0.02), concrete({ tint: [0.5, 0.5, 0.5] }));
  const colour = build.paint();
  build.add(build.rect([0.06, y1 + 0.03, BAY - 0.06, 3.38], 0.08, 0.015), metal({ tint: times(colour, 0.8) }));
  build.add(build.rect([0.16, y1 + 0.13, BAY - 0.16, 3.28], 0.11, 0.02), build.pick([metal, metal, planks])({ tint: times(colour, 1.7) }));
  build.add(build.rect([0, 3.4, BAY, FLOOR], 0.12, 0.02), concrete({ tint: [0.7, 0.7, 0.7] }));
  SHOPFRONTS[SHOP_ORDER[(cell * 5 + Math.floor(build.random() * 3)) % 16]](build, rect);
}

const LAYERS = {
  curtain: { draw: curtainWall, openings: [[0, 1, 0.27, 1]] },
  stone: { draw: windowWall('stone', 'sashPair', 0.17), openings: [[0.281, 0.719, 0.203, 0.8125]] },
  ribbon: { draw: ribbonWall, openings: [[0.02, 0.98, 0.453, 0.891]] },
  brick: { draw: windowWall('brick', 'steelSmall', 0.03), openings: [[0.14, 0.422, 0.25, 0.8125], [0.578, 0.86, 0.25, 0.8125]] },
  shopsA: { draw: shop, openings: [[0.0625, 0.9375, 0.11, 0.72]], isStreetLevel: true },
  shopsB: { draw: shop, openings: [[0.0625, 0.9375, 0.11, 0.72]], isStreetLevel: true },
  warehouse: { draw: warehouseWall, openings: [[0.167, 0.833, 0.25, 0.875]] },
};

/** Water stains running down from the ledge above and from the sill, gone at the sides of the bay where every wall has to look alike. */
function weather({ width, height, colour, rough, glass }, shadow, stain, random, sill) {
  const shifts = [random(), random()];
  const strengths = [0.15 + random() * 0.45, 0.2 + random() * 0.6];
  const texel = [0, 0, 0];
  for (let y = 0; y < height; y++) {
    const above = (1 - y / height) * FLOOR < sill ? 1 : 0;
    const drop = Math.min(0.999, ((y / height) * FLOOR - above * (FLOOR - sill)) / 2.4);
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const edge = Math.min(1, Math.min(x, width - 1 - x, height - 1 - y) / (width * 0.1)) * Math.min(1, (y + 1) / 12);
      const wet = sampleImage(stain, (x / width) * 1.3 + shifts[above], drop, texel)[0] * strengths[above] * edge * (1 - glass[i] * 0.7);
      for (let c = 0; c < 3; c++) colour[i * 3 + c] *= (1 - wet * 0.75) * (0.55 + 0.45 * shadow[i]);
      rough[i] = Math.min(1, rough[i] + wet * 0.15);
    }
  }
}

let shared;

/** Sixteen bays of one kind of facade, as the three images of a texture set. */
export async function bakeFacade(name) {
  shared ??= loadMaterials();
  const materials = await shared;
  const { draw, openings, isStreetLevel } = LAYERS[name];
  const view = createWallView([PIXELS, PIXELS], [BAY, FLOOR]);
  const layer = createMaps(PIXELS * CELLS, PIXELS * CELLS);
  const random = createRandom([...name].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7));
  for (let index = 0; index < CELLS * CELLS; index++) {
    view.clear();
    draw(createBuilder(view.add, materials, random), openings, index);
    const cell = view.develop();
    const shadow = occlusion(cell, BAY / PIXELS);
    weather(cell, shadow, materials.stain, random, isStreetLevel ? 0 : openings[0][2] * FLOOR);
    storeView(layer, cell, shadow, [(index % CELLS) * PIXELS, Math.floor(index / CELLS) * PIXELS], { alpha: cell.glass, mask: cell.wall });
  }
  return { ...layer, openings };
}

export async function buildFacade(name) {
  const { openings, ...images } = await bakeFacade(name);
  return { ...(await saveMaps(`facades/${name}`, images)), metres: [BAY * CELLS, FLOOR * CELLS], cells: CELLS, openings };
}
