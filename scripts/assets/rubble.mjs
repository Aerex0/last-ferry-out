import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { createRandom } from '../../src/core/math.js';
import { MODELS } from './catalogue.mjs';
import { createFlatAtlas } from './flatAtlas.mjs';
import { merge, place, simplify, transform, withNormals } from './geometry.mjs';
import { grade, paste } from './image.mjs';
import { saveModel } from './models.mjs';
import { openModel } from './modelSources.mjs';
import { saveMaps } from './surfaces.mjs';
import { createMaps } from './wallView.mjs';

const PIXELS = 2048;
const CELL = 512;

const MAX_CORNERS = 48;
/** Every piece of rubble shares one texture: scans in cells of 512 pixels, flat materials in the lower half. */
const SCANS = {
  chunkBricks: { cell: [0, 0] },
  chunkPlaster: { cell: [1, 0] },
  chunkWall: { cell: [2, 0] },
  chunkStone: { cell: [3, 0], saturation: 0.6 },
  chunkBrick: { cell: [0, 1], saturation: 0.7 },
  chunkMortar: { cell: [1, 1] },
  chunkConcrete: { cell: [2, 1] },
};
/** metres: how much of the surface the cell shows. */
const FLATS = {
  rust: { surface: 'rust', cell: [3, 1], cells: [1, 1], metres: [1.25, 1.25] },
  debris: { surface: 'rubble', cell: [0, 2], cells: [2, 2], metres: [2, 2], mean: [0.17, 0.155, 0.135] },
  broken: { surface: 'concreteBroken', cell: [2, 2], cells: [2, 1], metres: [2, 1], saturation: 0.08 },
  smooth: { surface: 'concrete', cell: [2, 3], cells: [2, 1], metres: [2, 1] },
};

const { onFlat, inCell, loadFlats } = createFlatAtlas(FLATS, PIXELS / CELL);

async function loadScan(name, { cell, saturation = 1 }, atlas) {
  const { geometry, ...images } = await openModel({ from: MODELS[name].from, pixels: CELL, lod: 5 });
  grade(images.colour, { saturation });
  for (const [map, image] of Object.entries(images)) paste(atlas[map], image, cell.map((index) => index * CELL));
  return place(geometry, { pivot: 'middle' });
}

/** A scan at the wanted level of detail, with its texture coordinates moved to its cell of the shared texture. */
function chunk(chunks, name, triangles) {
  const lighter = simplify(chunks[name], triangles);
  const uv = new Float32Array(lighter.uv.length);
  for (let i = 0; i < uv.length; i += 2) uv.set(inCell(SCANS[name].cell, [1, 1], lighter.uv[i], lighter.uv[i + 1]), i);
  return { ...lighter, uv };
}

async function loadKit() {
  const atlas = createMaps(PIXELS, PIXELS);
  const [chunks] = await Promise.all([
    Promise.all(Object.entries(SCANS).map(async ([name, scan]) => [name, await loadScan(name, scan, atlas)])),
    loadFlats(atlas),
  ]);
  return { chunks: Object.fromEntries(chunks), textures: await saveMaps('models/rubble', atlas) };
}

const between = (random, low, high) => low + random() * (high - low);

function moved({ position, normal, ...rest }, at, turn, scale = 1) {
  const matrix = new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(scale, scale, scale));
  const direction = new Matrix4().makeRotationFromEuler(new Euler(...turn));
  return { ...rest, position: transform(position, matrix.elements, false), normal: transform(normal, direction.elements, true) };
}

/** A rusty bar from `from` along `heading` in the plane of a slab, sagging towards its end. */
function rebar(random, from, heading, length, { sides, steps }) {
  const radius = 0.008;
  const [bend, sag, shift] = [between(random, -0.9, 0.9), between(random, -1.1, 0.7), random()];
  const bar = { position: [], uv: [], indices: [] };
  const point = [...from];
  for (let step = 0; step <= steps; step++) {
    const along = step / steps;
    const yaw = heading + bend * along ** 2;
    const pitch = sag * along ** 2;
    const ahead = [Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)];
    const side = [-Math.sin(yaw), 0, Math.cos(yaw)];
    const up = [-Math.cos(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.sin(yaw) * Math.sin(pitch)];
    for (let i = 0; i <= sides; i++) {
      const angle = (i / sides) * Math.PI * 2;
      bar.position.push(...point.map((value, axis) => value + (side[axis] * Math.cos(angle) + up[axis] * Math.sin(angle)) * radius));
      bar.uv.push(...onFlat('rust', shift + (i / sides) * 0.05, along * length));
    }
    if (step > 0) {
      const last = bar.position.length / 3 - sides - 1;
      for (let i = last; i < last + sides; i++) bar.indices.push(i - sides - 1, i, i - sides, i - sides, i, i + 1);
    }
    point.forEach((value, axis) => { point[axis] = value + (ahead[axis] * length) / steps; });
  }
  return withNormals(bar);
}

/** A torn-off piece of floor: smooth above and below, broken all around, with reinforcement sticking out. */
function slab({ size: [width, thickness, depth], seed }, { corners, layers, bars, ...bar }) {
  const random = createRandom(seed);
  const wobble = [0, 1, 2].map(() => between(random, 0, Math.PI * 2));
  const outline = Array.from({ length: MAX_CORNERS }, (_, i) => {
    const angle = (i / MAX_CORNERS) * Math.PI * 2;
    const box = Math.min(1.22, 1 / Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))));
    const swing = 0.07 * Math.sin(angle * 3 + wobble[0]) + 0.05 * Math.sin(angle * 5 + wobble[1]) + 0.03 * Math.sin(angle * 11 + wobble[2]);
    const reach = box * (0.88 + swing + between(random, -0.035, 0.035));
    return {
      x: (Math.cos(angle) * reach * width) / 2, z: (Math.sin(angle) * reach * depth) / 2,
      chips: [1, -1].map(() => 0.35 * thickness * random() ** 3), bulges: Array.from({ length: 6 }, () => between(random, -0.035, 0.03)),
    };
  }).filter((_, i) => i % (MAX_CORNERS / corners) === 0);

  const face = (sign) => {
    const sheet = { position: [0, (sign * thickness) / 2, 0], uv: onFlat('smooth', width / 2, depth / 2), indices: [] };
    for (const [ring, reach] of [0.55, 0.93, 1].entries()) {
      outline.forEach(({ x, z, chips }, i) => {
        const y = thickness / 2 - (ring === 2 ? chips[sign > 0 ? 0 : 1] : 0);
        sheet.position.push(x * reach, sign * y, z * reach);
        sheet.uv.push(...onFlat('smooth', x * reach + width / 2, z * reach + depth / 2));
        const outer = 1 + ring * corners;
        const [a, b] = [outer + i, outer + ((i + 1) % corners)];
        const triangles = ring === 0 ? [[0, b, a]] : [[a - corners, b - corners, a], [b - corners, b, a]];
        for (const triangle of triangles) sheet.indices.push(...(sign > 0 ? triangle : triangle.toReversed()));
      });
    }
    return withNormals(sheet);
  };

  const rim = { position: [], uv: [], indices: [] };
  let around = random() * 2;
  for (let i = 0; i <= corners; i++) {
    const { x, z, chips, bulges } = outline[i % corners];
    const [top, bottom] = [thickness / 2 - chips[0], chips[1] - thickness / 2];
    const span = Math.hypot(x, z);
    for (let layer = 0; layer <= layers; layer++) {
      const isEdge = layer === 0 || layer === layers;
      const reach = 1 + (isEdge ? 0 : bulges[layer]) / span;
      const y = top + ((bottom - top) * layer) / layers;
      rim.position.push(x * reach, y, z * reach);
      rim.uv.push(...onFlat('broken', around, 0.35 + y));
      if (i === 0 || layer === layers) continue;
      const at = i * (layers + 1) + layer;
      const before = at - layers - 1;
      rim.indices.push(before, at, before + 1, before + 1, at, at + 1);
    }
    const next = outline[(i + 1) % corners];
    around += Math.hypot(next.x - x, next.z - z);
  }

  const parts = [face(1), face(-1), withNormals(rim)];
  for (let i = 0; i < bars; i++) {
    const isAcross = i % 3 === 2;
    const [half, other] = isAcross ? [depth / 2, width / 2] : [width / 2, depth / 2];
    const sign = random() < 0.5 ? 1 : -1;
    const [start, offset] = [sign * half * 0.55, between(random, -0.72, 0.72) * other];
    const heading = (isAcross ? Math.PI / 2 : 0) + (sign < 0 ? Math.PI : 0);
    parts.push(rebar(random, isAcross ? [offset, 0, start] : [start, 0, offset], heading, half * 0.4 + between(random, 0.12, 0.5), bar));
  }
  return merge(parts);
}

const SLAB_LEVELS = [
  { corners: 48, layers: 5, bars: 9, sides: 5, steps: 6 },
  { corners: 16, layers: 2, bars: 6, sides: 3, steps: 3 },
  { corners: 8, layers: 1, bars: 0 },
];

/** How a heap is covered: share of its pieces, triangles of each, detail of its slabs and grid of the ground below in metres. */
const HEAP_LEVELS = [
  { share: 1, triangles: 130, slab: SLAB_LEVELS[1], step: 0.25 },
  { share: 0.6, triangles: 60, slab: SLAB_LEVELS[2], step: 0.5 },
  { share: 0.25, triangles: 24, slab: SLAB_LEVELS[2], step: 1 },
];

/** Height of a heap where `reach` is 0 in the middle and 1 at its foot; below the ground further out. */
const heapHeight = (reach, height) => (reach < 1 ? height * (1 - reach ** 1.7) ** 1.15 : -0.25 * (reach - 1)) - 0.03;

/** A grid that follows the folds of the mirrored texture. */
function heapGround({ size: [width, height, depth], seed }, step) {
  const ground = { position: [], uv: [], indices: [] };
  const [columns, rows] = [width, depth].map((length) => Math.ceil((length * 0.55) / step));
  for (let row = -rows; row <= rows; row++) {
    for (let column = -columns; column <= columns; column++) {
      const [x, z] = [column * step, row * step];
      const bump = Math.sin(x * 5.3 + seed) * Math.sin(z * 4.7 + seed * 2);
      const reach = Math.hypot(x / (width / 2), z / (depth / 2)) * (1 + 0.1 * bump);
      ground.position.push(x, heapHeight(reach, height) + 0.06 * bump, z);
      ground.uv.push(...onFlat('debris', x, z));
      if (row === -rows || column === -columns) continue;
      const at = ground.position.length / 3 - 1;
      const above = at - columns * 2 - 1;
      ground.indices.push(above - 1, at - 1, above, above, at - 1, at);
    }
  }
  return withNormals(ground);
}

function heap(recipe, level, chunks) {
  const { size: [width, height, depth], pieces, slabs, seed } = recipe;
  const random = createRandom(seed);
  const light = Object.keys(chunks).map((name) => chunk(chunks, name, level.triangles));
  const parts = [heapGround(recipe, level.step)];
  for (let i = 0; i < slabs; i++) {
    const [angle, reach] = [between(random, 0, Math.PI * 2), between(random, 0.25, 0.65)];
    const at = [Math.cos(angle) * reach * (width / 2), heapHeight(reach, height) + 0.08, Math.sin(angle) * reach * (depth / 2)];
    const piece = slab({ size: [between(random, 0.9, 1.7), between(random, 0.14, 0.2), between(random, 0.6, 0.95)], seed: seed * 10 + i }, level.slab);
    parts.push(moved(piece, at, [between(random, -0.6, 0.6), between(random, 0, Math.PI), between(random, -0.6, 0.6)]));
  }
  for (let i = 0; i < pieces; i++) {
    const [angle, reach, scale] = [between(random, 0, Math.PI * 2), Math.sqrt(random()) * 1.12, between(random, 0.7, 1) + 1.1 * random() ** 4];
    const at = [Math.cos(angle) * reach * (width / 2), Math.max(0.03, heapHeight(reach, height)) + between(random, 0, 0.09) * scale, Math.sin(angle) * reach * (depth / 2)];
    const turn = [between(random, -0.7, 0.7), between(random, 0, Math.PI * 2), between(random, -0.7, 0.7)];
    const kind = Math.floor(random() * light.length);
    if (i < pieces * level.share) parts.push(moved(light[kind], at, turn, scale * (1 + (1 - level.share) * 0.5)));
  }
  return merge(parts);
}

let kit;

/** recipe.shape: 'chunk' is one of the scans, 'slab' a broken plate with bent bars, 'heap' a pile of both. */
export async function buildRubble(name, recipe) {
  kit ??= loadKit();
  const { chunks, textures } = await kit;
  const shapes = {
    chunk: () => recipe.triangles.map((triangles) => chunk(chunks, name, triangles)),
    slab: () => SLAB_LEVELS.map((level) => slab(recipe, level)),
    heap: () => HEAP_LEVELS.map((level) => heap(recipe, level, chunks)),
  };
  return saveModel(name, shapes[recipe.shape](), textures, recipe);
}
