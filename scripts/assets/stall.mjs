import { createRandom, lerp } from '../../src/core/math.js';
import { createFlatAtlas } from './flatAtlas.mjs';
import { merge, withNormals } from './geometry.mjs';
import { decode, grade, toLinear, toSrgb } from './image.mjs';
import { saveModel } from './models.mjs';
import { box } from './solids.mjs';
import { saveMaps } from './surfaces.mjs';
import { openTextureSet } from './textureSets.mjs';
import { createMaps } from './wallView.mjs';

const PIXELS = 1024;
const [WIDTH, DEPTH] = [2.4, 1.7];
const COUNTER = 0.86;

/** The texture holds two cloths of 2.6 x 1.3 metres above two rows of planks. */
const CLOTHS = { red: { row: 0, dye: [0.42, 0.055, 0.04] }, blue: { row: 1, dye: [0.05, 0.12, 0.2] } };
const CLOTH_METRES = [2.6, 1.3];
const PALE = [0.5, 0.45, 0.36];
const STRIPE = 0.2;
const { inCell, onFlat, loadFlats } = createFlatAtlas({ wood: { surface: 'planks', cell: [0, 2], cells: [4, 2], metres: [2, 1] } }, 4);
const onCloth = (cloth, x, y) => inCell([0, CLOTHS[cloth].row], [4, 1], 0.005 + (0.99 * x) / CLOTH_METRES[0], 0.02 + (0.96 * y) / CLOTH_METRES[1]);

/** Striped canvas, bleached unevenly and stained by the rain that ran down it. */
async function paintCloths(atlas) {
  const linen = openTextureSet('polyhaven/rough_linen', '1K');
  const size = [512, 512];
  const [weave, relief, stain] = await Promise.all([
    linen.load('colour', size), linen.load('normal', size), openTextureSet('ambientcg/Leaking001', '1K').load('opacity', size),
  ]);
  grade(weave, { saturation: 0, mean: 0.5 });
  const rows = PIXELS / 4;
  for (const { row, dye } of Object.values(CLOTHS)) {
    for (let i = 0; i < PIXELS * rows; i++) {
      const [x, y] = [i % PIXELS, Math.floor(i / PIXELS)];
      const metres = (x / PIXELS) * CLOTH_METRES[0];
      const from = (((y * 2) % 512) * 512 + ((x + row * 97) % 512)) * 4;
      const drop = ((((y + 40) * 1.6) % 512 | 0) * 512 + ((x * 0.8 + row * 200) % 512 | 0)) * 4;
      const dirt = 1 - 0.55 * (stain.data[drop] / 255) * lerp(0.5, 1, y / rows) - 0.18 * (y / rows);
      const to = ((row * rows + y) * PIXELS + x) * 4;
      const paint = Math.floor(metres / STRIPE) % 2 ? dye : PALE;
      for (let c = 0; c < 3; c++) {
        const faded = lerp(paint[c], PALE[c], 0.16);
        atlas.colour.data[to + c] = 255 * toSrgb(Math.min(1, faded * lerp(1, toLinear(weave.data[from + c] / 255) * 2, 0.8) * dirt));
        atlas.normal.data[to + c] = relief.data[from + c];
        atlas.orm.data[to + c] = [255, 225, 0][c];
      }
      for (const image of Object.values(atlas)) image.data[to + 3] = 255;
    }
  }
}

async function bake() {
  const atlas = createMaps(PIXELS, PIXELS);
  await Promise.all([loadFlats(atlas), paintCloths(atlas)]);
  return saveMaps('models/stall', atlas);
}

/** Where the first plank of the photo starts and how wide each one is, in metres. */
const PLANK = { first: 0.131, width: 0.2225 };

/** Every board shows a plank of its own, with the grain along its longest side. */
function board(random, low, high) {
  const lengths = high.map((value, axis) => value - low[axis]);
  const long = lengths.indexOf(Math.max(...lengths));
  const axes = [long, ...[0, 1, 2].filter((axis) => axis !== long)];
  const [left, shift] = [PLANK.first + Math.floor(random() * 8) * PLANK.width, random()];
  return box(low, high, (point, face) => {
    const [along, across] = axes.filter((axis) => axis !== face.axis);
    return onFlat('wood', left + point[across] - low[across], shift + point[along]);
  });
}

function woodwork(random, detail) {
  const [w, d] = [WIDTH / 2, DEPTH / 2];
  const between = (low, high) => low + random() * (high - low);
  const parts = [];
  const post = 0.035;
  for (const x of [-w + 0.06, w - 0.06]) {
    parts.push(board(random, [x - post, 0, d - 0.06 - post], [x + post, 2.05, d - 0.06 + post]), board(random, [x - post, 0, -d + 0.06 - post], [x + post, 2.42, -d + 0.06 + post]));
  }
  const planks = detail === 0 ? 6 : 1;
  const span = (d + 0.12) / planks;
  for (let i = 0; i < planks; i++) {
    const [z, lift] = [-0.1 + i * span, planks > 1 ? between(-0.006, 0.006) : 0];
    parts.push(board(random, [-w + between(-0.03, 0.03), COUNTER + lift, z], [w + between(-0.03, 0.03), COUNTER + 0.028 + lift, z + span - 0.008]));
  }
  if (detail === 2) return parts;
  for (let i = 0; i < 3; i++) parts.push(board(random, [-w, 0.12 + i * 0.25, d - 0.045 + between(-0.004, 0.004)], [w, 0.12 + i * 0.25 + 0.21, d - 0.02]));
  parts.push(board(random, [-w + 0.05, 0.3, -d + 0.1], [w - 0.05, 0.33, d - 0.1]));
  for (const [y, z] of [[2.0, d - 0.06], [2.37, -d + 0.06]]) parts.push(board(random, [-w, y, z - 0.03], [w, y + 0.05, z + 0.03]));
  return parts;
}

/** A sheet from the high rail at the back to the low one in front, sagging between them, with a hem that hangs down. */
function canopy(random, cloth, columns, rows) {
  const [w, d] = [WIDTH / 2 + 0.08, DEPTH / 2 + 0.05];
  const sheet = { position: [], uv: [], indices: [] };
  const phase = random() * 6;
  for (let row = 0; row <= rows + 1; row++) {
    const isHem = row === rows + 1;
    const along = Math.min(1, row / rows);
    for (let column = 0; column <= columns; column++) {
      const across = column / columns;
      const sag = 0.1 * Math.sin(Math.PI * along) * (0.6 + 0.4 * Math.sin(across * 9 + phase)) + 0.03 * Math.sin(Math.PI * across);
      const wave = isHem ? 0.03 * Math.sin(across * 25 + phase) : 0;
      const hang = isHem ? 0.2 + 0.025 * Math.sin(across * 14 + phase) : 0;
      sheet.position.push(lerp(-w, w, across), lerp(2.47, 2.08, along) - sag - hang, lerp(-d, d, along) + 0.02 + wave);
      sheet.uv.push(...onCloth(cloth, across * WIDTH * 1.05, isHem ? 0 : lerp(CLOTH_METRES[1], 0.2, along)));
      if (row === 0 || column === 0) continue;
      const at = sheet.position.length / 3 - 1;
      const above = at - columns - 1;
      sheet.indices.push(above - 1, at - 1, above, above, at - 1, at);
    }
  }
  return withNormals(sheet);
}

let textures;

/** A market stall facing +z. The space on and below its counter is left for goods. */
export async function buildStall(name, { cloth, seed }) {
  textures ??= bake();
  const lods = [[14, 6], [6, 3], [2, 1]].map(([columns, rows], detail) => {
    const random = createRandom(seed);
    return merge([...woodwork(random, detail), canopy(random, cloth, columns, rows)]);
  });
  return saveModel(name, lods, await textures, { doubleSided: true });
}
