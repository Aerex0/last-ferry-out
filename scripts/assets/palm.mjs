import { createRandom } from '../../src/core/math.js';
import { merge } from './geometry.mjs';
import { saveModel } from './models.mjs';
import { bakePalm, FROND, STRIPS } from './palmTexture.mjs';
import { saveMaps } from './surfaces.mjs';

const TRUNK_REPEAT = 2.6;
const GOLDEN_ANGLE = 2.39996;

/** How much each level of detail spends; fewer fronds are made wider, so that the crown stays as dense. */
const LEVELS = [
  { fresh: 30, dry: 11, steps: 9, folds: 4, widen: 1, sides: 12, rings: 5 },
  { fresh: 21, dry: 6, steps: 5, folds: 2, widen: 1.2, sides: 7, rings: 2 },
  { fresh: 11, dry: 3, steps: 3, folds: 2, widen: 1.5, sides: 4, rings: 1 },
];

const between = (random, low, high) => low + random() * (high - low);
const lerp = ([low, high], share) => low + (high - low) * share;
const unit = (vector) => vector.map((value) => value / (Math.hypot(...vector) || 1));

function createGrid() {
  const grid = { position: [], normal: [], uv: [], indices: [] };
  const add = (position, normal, uv) => {
    grid.position.push(...position);
    grid.normal.push(...normal);
    grid.uv.push(...uv);
  };
  /** Joins the last two rows of `width` + 1 vertices. */
  const joinRows = (width) => {
    const upper = grid.position.length / 3 - width - 1;
    for (let i = upper; i < upper + width; i++) grid.indices.push(i - width - 1, i - width, i, i - width, i + 1, i);
  };
  return { grid, add, joinRows };
}

/** The trunk bows out and flares at its foot; every section repeats the same length of bark. */
function trunk({ height, radius, lean }, { sides, rings }) {
  const { grid, add, joinRows } = createGrid();
  for (let start = 0; start < height; start += TRUNK_REPEAT) {
    const length = Math.min(TRUNK_REPEAT, height - start);
    for (let ring = 0; ring <= rings; ring++) {
      const y = start + (length * ring) / rings;
      const share = y / height;
      const girth = radius * (1 - 0.32 * share + 0.4 * Math.exp(-y / 0.3)) * (1 + 0.025 * Math.sin(y * 5.1));
      for (let side = 0; side <= sides; side++) {
        const angle = (side / sides) * Math.PI * 2;
        const out = [Math.cos(angle), 0, -Math.sin(angle)];
        add([out[0] * girth + lean * share ** 2, y, out[2] * girth], out, [(length * ring) / rings / TRUNK_REPEAT, lerp(STRIPS.trunk, side / sides)]);
      }
      if (ring > 0) joinRows(sides);
    }
  }
  return grid;
}

/** A frond arches out of the crown and folds down on both sides of its stem. */
function frond({ crown, azimuth, lift, curl, fold, twist, length, width, strip }, { steps, folds }) {
  const { grid, add, joinRows } = createGrid();
  const out = [Math.cos(azimuth), 0, Math.sin(azimuth)];
  const centre = crown.map((value, axis) => value + out[axis] * 0.08);
  for (let step = 0; step <= steps; step++) {
    const along = step / steps;
    const pitch = lift - curl * along ** 1.4;
    const ahead = [out[0] * Math.cos(pitch), Math.sin(pitch), out[2] * Math.cos(pitch)];
    const above = [-out[0] * Math.sin(pitch), Math.cos(pitch), -out[2] * Math.sin(pitch)];
    const roll = twist * along;
    const side = [-out[2], 0, out[0]].map((value, axis) => value * Math.cos(roll) + above[axis] * Math.sin(roll));
    for (let i = 0; i <= folds; i++) {
      const across = (i / folds) * 2 - 1;
      const drop = fold * across ** 2 * (0.6 + 0.4 * along);
      const reach = across * (width / 2) * Math.cos(drop);
      const point = centre.map((value, axis) => value + side[axis] * reach - above[axis] * Math.abs(across) * (width / 2) * Math.sin(drop));
      const away = unit(point.map((value, axis) => value - crown[axis]));
      add(point, unit(above.map((value, axis) => value + away[axis] * 0.6 + side[axis] * across * 0.4)), [along, lerp(strip, i / folds)]);
    }
    if (step > 0) joinRows(folds);
    centre.forEach((value, axis) => { centre[axis] = value + (ahead[axis] * length) / steps; });
  }
  return grid;
}

function shape(recipe, level) {
  const { height, lean, spread, seed } = recipe;
  const crown = [lean, height - 0.05, 0];
  const parts = [trunk(recipe, level)];
  const random = createRandom(seed);
  const grow = (count, describe) => {
    for (let i = 0; i < count; i++) {
      const length = FROND.length * spread * between(random, 0.82, 1.05);
      const common = { crown, azimuth: i * GOLDEN_ANGLE + between(random, -0.2, 0.2), twist: between(random, -0.7, 0.7), length, width: FROND.width * spread * level.widen };
      parts.push(frond({ ...common, ...describe(i / count) }, level));
    }
  };
  grow(level.fresh, (age) => ({
    lift: 1.35 - 1.75 * age + between(random, -0.12, 0.12), curl: 1.1 + 0.5 * age + between(random, -0.15, 0.25), fold: between(random, 0.5, 0.95), strip: STRIPS.fresh,
  }));
  grow(level.dry, () => ({
    lift: between(random, -1.25, -0.55), curl: between(random, 0.1, 0.7), fold: between(random, 0.7, 1.25), length: FROND.length * spread * between(random, 0.5, 0.75), strip: STRIPS.dry,
  }));
  return merge(parts);
}

let textures;

export async function buildPalm(name, recipe) {
  textures ??= bakePalm().then((images) => saveMaps('models/palm', images));
  return saveModel(name, LEVELS.map((level) => shape(recipe, level)), await textures, { cutout: true, doubleSided: true });
}
