import { lerp, smoothstep } from '../../src/core/math.js';
import { SURFACES } from './catalogue.mjs';
import { merge } from './geometry.mjs';
import { grade } from './image.mjs';
import { saveModel } from './models.mjs';
import { box, rod } from './solids.mjs';
import { saveMaps } from './surfaces.mjs';
import { loadOrm, openTextureSet } from './textureSets.mjs';
import { createImageMaterial, createMaps, createPlainMaterial, createWallView, occlusion, panel, sampleImage, storeView } from './wallView.mjs';

const [LENGTH, HEIGHT, WIDTH] = [6.06, 2.59, 2.44];
const [POST, SILL, HEADER] = [0.15, 0.16, 0.1];
const RECESS = 0.035;
const ROD_RADIUS = 0.017;
const RODS = [0.36, 0.95, 1.49, 2.08];

/** Where each side stands in the texture, in pixels, and its real size. The strip of plain steel covers what no side shows. */
const PIXELS = 2048;
const SIDES = {
  long: { at: [0, 0], pixels: [2048, 1024], metres: [LENGTH, HEIGHT] },
  doors: { at: [0, 1024], pixels: [824, 1024], metres: [WIDTH, HEIGHT] },
  front: { at: [824, 1024], pixels: [824, 1024], metres: [WIDTH, HEIGHT] },
  steel: { at: [1648, 1024], pixels: [400, 1024], metres: [1.18, HEIGHT] },
};

const DARK = createPlainMaterial({ colour: [0.015, 0.015, 0.016], rough: 0.95 });

async function loadSteel(name) {
  const { from, metres, ...colouring } = SURFACES[name];
  const set = openTextureSet(from, '1K');
  const size = [1024, 1024];
  const [colour, normal, orm] = await Promise.all([set.load('colour', size), set.load('normal', size), loadOrm(set, size, { height: false })]);
  return createImageMaterial({ colour: grade(colour, colouring), normal, orm }, { tile: [metres, metres] });
}

function drawFrame(add, [width, height], steel) {
  add(panel([0, 0, width, SILL], 0, 0.008), steel);
  add(panel([0, height - HEADER, width, height], 0, 0.008), steel);
  for (const x of [0, width - POST]) add(panel([x, 0, x + POST, height], 0.002, 0.008), steel);
  for (const x of [0, width - 0.17]) {
    for (const y of [0, height - 0.12]) {
      add(panel([x, y, x + 0.17, y + 0.12], 0.008, 0.012), steel);
      add(panel([x + 0.05, y + 0.035, x + 0.12, y + 0.085], 0.01), DARK);
    }
  }
}

const DRAWINGS = {
  long(add, { waves, steel }) {
    add(panel([POST, SILL, LENGTH - POST, HEIGHT - HEADER], -RECESS), waves);
    drawFrame(add, [LENGTH, HEIGHT], steel);
    for (const x of [2.05, 3.65]) add(panel([x, 0.03, x + 0.36, 0.14], 0.004), DARK);
  },
  front(add, { waves, steel }) {
    add(panel([POST, SILL, WIDTH - POST, HEIGHT - HEADER], -RECESS), waves);
    drawFrame(add, [WIDTH, HEIGHT], steel);
  },
  doors(add, { steel }) {
    add(panel([0, 0, WIDTH, HEIGHT], -0.09), DARK);
    drawFrame(add, [WIDTH, HEIGHT], steel);
    for (const [left, right] of [[0.14, 1.213], [1.227, WIDTH - 0.14]]) {
      add(panel([left, SILL, right, HEIGHT - HEADER], -0.07), DARK);
      add(panel([left + 0.03, SILL + 0.03, right - 0.03, HEIGHT - HEADER - 0.03], -0.06, 0.01), steel);
      for (let y = 0.36; y < 2.3; y += 0.4) add(panel([left + 0.07, y, right - 0.07, y + 0.21], -0.035, 0.025), steel);
    }
    for (const x of [0.09, WIDTH - 0.19]) for (const y of [0.35, 0.95, 1.55, 2.15]) add(panel([x, y, x + 0.1, y + 0.1], 0.02, 0.014), steel);
    for (const x of RODS) {
      for (const y of [0.1, 0.75, 1.75, 2.42]) add(panel([x - 0.055, y, x + 0.055, y + 0.09], 0.01, 0.014), steel);
      add(panel([x - ROD_RADIUS, 0.05, x + ROD_RADIUS, 2.54], 0.03, 0.013), steel);
    }
    for (const x of [RODS[1], RODS[2]]) {
      const reach = x < WIDTH / 2 ? -0.42 : 0.42;
      const [low, high] = [Math.min(x, x + reach), Math.max(x, x + reach)];
      add(panel([low, 1.18, high, 1.215], 0.05, 0.01), steel);
      add(panel([x + reach - 0.05, 1.12, x + reach + 0.05, 1.26], 0.03, 0.012), steel);
    }
  },
  steel(add, { steel }) {
    add(panel([0, 0, SIDES.steel.metres[0], HEIGHT], 0), steel);
  },
};

const hash = (x, y) => {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
};
function noise(x, y) {
  const [column, row] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [smoothstep(0, 1, x - column), smoothstep(0, 1, y - row)];
  return lerp(lerp(hash(column, row), hash(column + 1, row), fx), lerp(hash(column, row + 1), hash(column + 1, row + 1), fx), fy);
}
/** Blotches of every size, from 0 to 1. */
const blotches = (x, y) => [1, 2, 4, 8, 16].reduce((sum, scale) => sum + noise(x * scale + scale * 7, y * scale) / scale, 0) / 1.94;

/** Rust eats in from the edges and runs down with the rain, dirt collects in the grooves and near the ground. Returns where paint is left. */
function weather(view, shadow, [wide, high], stain, rust, shift) {
  const paint = new Float32Array(view.width * view.height);
  const [streak, flake] = [[0, 0, 0], { colour: [0, 0, 0], normal: [0, 0, 0] }];
  for (let i = 0; i < view.width * view.height; i++) {
    const [x, y] = [(((i % view.width) + 0.5) / view.width) * wide, (1 - (Math.floor(i / view.width) + 0.5) / view.height) * high];
    const edge = Math.max(Math.exp(-y / 0.2), 0.8 * Math.exp((y - high) / 0.12), 0.5 * Math.exp(-Math.min(x, wide - x) / 0.12));
    const spread = blotches(x * 3.1 + shift, y * 2.6);
    const chips = blotches(x * 14 + shift, y * 11);
    const rusty = Math.max(smoothstep(0.74, 0.78, spread + 0.16 * edge), 0.9 * smoothstep(0.77, 0.8, chips + 0.12 * edge));
    const run = sampleImage(stain, x / 1.9 + shift, Math.min(0.99, (high - y) / 2.7), streak)[0] * smoothstep(0.35, 0.7, noise(x * 1.7 + shift, 3));
    rust.shade(x, y, flake);
    const grime = (0.5 + 0.5 * shadow[i]) * lerp(0.62, 1, smoothstep(-0.1, 0.8, y + spread * 0.3));
    for (let c = 0; c < 3; c++) {
      const wet = lerp(view.colour[i * 3 + c], [0.13, 0.085, 0.06][c], run * 0.6);
      view.colour[i * 3 + c] = lerp(wet, flake.colour[c] * 0.75, rusty) * grime;
    }
    view.rough[i] = lerp(lerp(view.rough[i], 0.75, run), 0.93, rusty);
    view.metal[i] = 0;
    paint[i] = 1 - smoothstep(0.55, 0.95, rusty);
  }
  return paint;
}

async function bake() {
  const [waves, steel, rust, stain] = await Promise.all([
    loadSteel('container'), loadSteel('metal'), loadSteel('rust'), openTextureSet('ambientcg/Leaking001', '1K').load('opacity', [1024, 1024]),
  ]);
  const maps = createMaps(PIXELS, PIXELS);
  Object.entries(SIDES).forEach(([name, { at, pixels, metres }], index) => {
    const view = createWallView(pixels, metres);
    view.clear();
    DRAWINGS[name](view.add, { waves, steel });
    const side = view.develop();
    const shadow = occlusion(side, metres[1] / pixels[1]);
    const paint = weather(side, shadow, metres, stain, rust, index * 5.3);
    storeView(maps, side, shadow, at, { mask: paint });
  });
  return maps;
}

/** Texture coordinates of a point in metres on one side of the container, seen from outside. */
function onSide(name, x, y) {
  const { at, pixels, metres } = SIDES[name];
  const inside = (value) => Math.min(0.998, Math.max(0.002, value));
  return [(at[0] + inside(x / metres[0]) * pixels[0]) / PIXELS, 1 - (at[1] + inside(1 - y / metres[1]) * pixels[1]) / PIXELS];
}

/** Every face shows what its side of the container shows at that place; the roof borrows the waves of the long side. */
const project = ([x, y, z], { axis, sign }) => {
  if (axis === 2) return onSide('long', LENGTH / 2 + x * sign, y);
  if (axis === 0) return onSide(sign > 0 ? 'doors' : 'front', WIDTH / 2 - z * sign, y);
  return onSide('long', LENGTH / 2 + x, lerp(SILL + 0.1, HEIGHT - HEADER - 0.1, z / WIDTH + 0.5));
};
const onSteel = ([x, y, z], { axis }) => onSide('steel', 0.2 + (axis === 0 ? Math.abs(z) % 0.8 : Math.abs(x) % 0.8), axis === 1 ? Math.abs(x) % HEIGHT : y);
/** Beams show their own side of the container to the outside and plain steel elsewhere. */
const beam = (low, high) => {
  const isOutside = ([x, y, z], { axis }) => [LENGTH / 2, Infinity, WIDTH / 2][axis] <= Math.abs([x, y, z][axis]) + 0.01;
  return box(low, high, (point, face) => (isOutside(point, face) ? project : onSteel)(point, face));
};

function frame() {
  const [l, w, h] = [LENGTH / 2, WIDTH / 2, HEIGHT];
  const beams = [];
  for (const side of [-1, 1]) {
    const across = (depth) => [Math.min(side * w, side * (w - depth)), Math.max(side * w, side * (w - depth))];
    for (const [low, high, depth] of [[0, SILL, 0.1], [h - HEADER, h, 0.08]]) beams.push(beam([-l + POST, low, across(depth)[0]], [l - POST, high, across(depth)[1]]));
    const along = (depth) => [Math.min(side * l, side * (l - depth)), Math.max(side * l, side * (l - depth))];
    for (const [low, high] of [[0, SILL], [h - HEADER, h]]) beams.push(beam([along(0.1)[0], low, -w + POST], [along(0.1)[1], high, w - POST]));
    for (const end of [0, 1]) beams.push(beam([end ? l - POST : -l, 0, across(POST)[0]], [end ? l : POST - l, h, across(POST)[1]]));
  }
  return merge(beams);
}

function castings() {
  const [l, w, h, lip] = [LENGTH / 2, WIDTH / 2, HEIGHT, 0.008];
  const corners = [];
  for (const x of [-l - lip, l - 0.17]) for (const y of [-lip, h - 0.12]) for (const z of [-w - lip, w - 0.16]) {
    corners.push(beam([x, y, z], [x + 0.17 + lip, y + 0.12 + lip, z + 0.16 + lip]));
  }
  return merge(corners);
}

/** The five visible skins between the beams, set back behind them. */
function skins(recess) {
  const [l, w] = [LENGTH / 2 - recess, WIDTH / 2 - recess];
  return box([-l, 0.1, -w], [l - recess, HEIGHT - 0.02, w], project);
}

function locks() {
  const parts = RODS.map((x) => rod([LENGTH / 2 - 0.02, 0.05, WIDTH / 2 - x], ROD_RADIUS, 2.49, 6, ([, y], around) => onSide('doors', x + (around - 0.5) * 0.03, y)));
  for (const x of [RODS[1], RODS[2]]) {
    const reach = x < WIDTH / 2 ? 0.42 : -0.42;
    const z = WIDTH / 2 - x;
    parts.push(box([LENGTH / 2 - 0.005, 1.18, Math.min(z, z + reach)], [LENGTH / 2 + 0.02, 1.215, Math.max(z, z + reach)], project));
  }
  return merge(parts);
}

const LEVELS = [
  () => merge([skins(RECESS), frame(), castings(), locks()]),
  () => merge([skins(RECESS), frame()]),
  () => skins(0),
];

/** A twenty-foot container along the x axis with its doors at +x. Its paint is grey, to be multiplied with any colour. */
export async function buildContainer(name) {
  return saveModel(name, LEVELS.map((shape) => shape()), await saveMaps(`models/${name}`, await bake()), { painted: true });
}
