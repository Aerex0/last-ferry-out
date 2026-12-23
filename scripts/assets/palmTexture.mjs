import { createRandom, smoothstep } from '../../src/core/math.js';
import { SURFACES } from './catalogue.mjs';
import { bleed, grade } from './image.mjs';
import { loadOrm, openTextureSet } from './textureSets.mjs';
import { createImageMaterial, createMaps, createWallView, occlusion, storeView } from './wallView.mjs';

const ATLAS = 'pbrpx/Textures/PX_Chamaedorea_elegans_Atlas_01';
const PIXELS = 2048;
const FROND_ROWS = 640;
const TRUNK_ROWS = PIXELS - FROND_ROWS * 2;
/** Rows kept free at the edges of a frond, so that smaller mipmaps do not mix it with its neighbours. */
const MARGIN = 24;
const DRAWN_WIDTH = 1.35;
export const FROND = { length: 4, width: DRAWN_WIDTH * (1 - (MARGIN * 2) / FROND_ROWS) };

/** Where the texture keeps its pieces: [v at the bottom, v at the top]; u runs from the foot to the tip. */
export const STRIPS = {
  fresh: [1 - (FROND_ROWS - MARGIN) / PIXELS, 1 - MARGIN / PIXELS],
  dry: [1 - (FROND_ROWS * 2 - MARGIN) / PIXELS, 1 - (FROND_ROWS + MARGIN) / PIXELS],
  trunk: [8 / PIXELS, (TRUNK_ROWS - 8) / PIXELS],
};

/** Straight leaflets of the scanned plant, from foot to tip, and a piece of its stem: [u, v]. */
const LEAFLETS = [
  { foot: [0.65, 0.319], tip: [0.846, 0.135], half: 0.014 },
  { foot: [0.632, 0.533], tip: [0.955, 0.373], half: 0.021 },
  { foot: [0.626, 0.681], tip: [0.985, 0.648], half: 0.021 },
  { foot: [0.64, 0.383], tip: [0.443, 0.184], half: 0.016 },
  { foot: [0.622, 0.606], tip: [0.312, 0.392], half: 0.022 },
  { foot: [0.62, 0.69], tip: [0.312, 0.465], half: 0.022 },
];
const STEM = { foot: [0.0615, 0.97], tip: [0.0615, 0.8], half: 0.006 };

const mix = (from, to, share) => from.map((value, axis) => value + (to[axis] - value) * share);

/** A narrow strip along a bending line, with the picture of a leaf stretched over it. */
function ribbon({ foot, angle, bend, length, width, depth, picture, steps = 8, taper }) {
  const strip = { position: [], normal: [], uv: [], indices: [] };
  const across = picture.tip.map((value, axis) => value - picture.foot[axis]);
  const span = Math.hypot(...across);
  const side = [-across[1] / span, across[0] / span];
  let [x, y] = foot;
  for (let step = 0; step <= steps; step++) {
    const along = step / steps;
    const heading = angle + bend * along;
    const half = (width / 2) * taper(along);
    const centre = mix(picture.foot, picture.tip, 0.1 + 0.72 * along);
    for (const edge of [-1, 1]) {
      strip.position.push(x - Math.sin(heading) * half * edge, y + Math.cos(heading) * half * edge, depth);
      strip.normal.push(0, edge * -0.35 * Math.cos(heading), 1);
      strip.uv.push(...centre.map((value, axis) => value + side[axis] * edge * picture.half * taper(along) * 0.8));
    }
    if (step < steps) strip.indices.push(...[0, 1, 2, 1, 3, 2].map((corner) => step * 2 + corner));
    x += (Math.cos(heading) * length) / steps;
    y += (Math.sin(heading) * length) / steps;
  }
  return strip;
}

const leafTaper = (along) => Math.min(1, 0.25 + along * 5) * Math.sqrt(Math.max(0.0004, 1 - along ** 2.2));

/** `wear`: 0 for a whole frond, towards 1 for one with bent and missing leaflets. */
function drawFrond(view, random, wear, [leaf, paleLeaf, stem]) {
  const middle = DRAWN_WIDTH / 2;
  const between = (low, high) => low + random() * (high - low);
  for (let x = 0.55, i = 0; x < FROND.length - 0.12; x += 0.058, i++) {
    const share = x / FROND.length;
    const reach = 0.3 + 0.42 * smoothstep(0.1, 0.35, share) - 0.5 * smoothstep(0.55, 1.05, share);
    for (const side of [-1, 1]) {
      if (random() < wear * 0.4) continue;
      const lean = (1.2 - 0.85 * share ** 1.5) * between(0.9, 1.08) + (random() < wear ? between(-0.4, 0.3) : 0);
      const picture = LEAFLETS[Math.floor(random() * LEAFLETS.length)];
      view.add(ribbon({
        foot: [x + between(-0.012, 0.012), middle + side * 0.008], angle: side * lean, bend: -side * between(0.12, 0.35 + wear * 0.4),
        length: reach * between(0.86, 1.05) * (1 - (random() < wear ? between(0, 0.45) : 0)), width: between(0.03, 0.041),
        depth: 0.004 * (i % 5) + between(0, 0.004), picture, taper: leafTaper,
      }), random() < 0.25 ? paleLeaf : leaf);
    }
  }
  view.add(ribbon({
    foot: [0, middle], angle: 0, bend: 0, length: FROND.length, width: 0.055, depth: 0.05, picture: STEM, steps: 24, taper: (along) => 1.02 - along * 0.88,
  }), stem);
}

function drawTrunk(view, material) {
  const [width, height] = [FROND.length, 1];
  view.add({
    position: [0, 0, 0, width, 0, 0, width, height, 0, 0, height, 0], normal: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
    uv: [0, 0, 0, 2, 1, 2, 1, 0], indices: [0, 1, 2, 0, 2, 3],
  }, material);
}

async function loadLeaf() {
  const set = openTextureSet(ATLAS, '2K');
  const size = [2048, 2048];
  const [colour, normal, orm] = await Promise.all([set.load('colour', size), set.load('normal', size), loadOrm(set, size, { height: false })]);
  return (mean, saturation) => createImageMaterial({ colour: grade({ ...colour, data: Buffer.from(colour.data) }, { mean, saturation }), normal, orm });
}

async function loadBark() {
  const { from, ...colouring } = SURFACES.bark;
  const set = openTextureSet(from, '2K');
  const size = [2048, 2048];
  const [colour, normal, orm] = await Promise.all([set.load('colour', size), set.load('normal', size), loadOrm(set, size, { height: false })]);
  return createImageMaterial({ colour: grade(colour, colouring), normal, orm });
}

/** A fresh frond, a dry one and the trunk under each other in one texture set. */
export async function bakePalm() {
  const [leaf, bark] = await Promise.all([loadLeaf(), loadBark()]);
  const images = createMaps(PIXELS, PIXELS);
  const random = createRandom(11);
  const fresh = [leaf([0.088, 0.1, 0.036], 0.7), leaf([0.135, 0.125, 0.048], 0.7), leaf([0.042, 0.038, 0.016], 0.8)];
  const dry = [leaf([0.24, 0.17, 0.1], 0.3), leaf([0.32, 0.25, 0.15], 0.3), leaf([0.05, 0.036, 0.022], 0.6)];
  const strips = [
    [FROND_ROWS, DRAWN_WIDTH, (view) => drawFrond(view, random, 0.08, fresh)],
    [FROND_ROWS, DRAWN_WIDTH, (view) => drawFrond(view, random, 0.55, dry)],
    [TRUNK_ROWS, 1, (view) => drawTrunk(view, bark)],
  ];
  let row = 0;
  for (const [rows, height, draw] of strips) {
    const view = createWallView([PIXELS, rows], [FROND.length, height]);
    view.clear();
    draw(view);
    const strip = view.develop();
    storeView(images, strip, occlusion(strip, FROND.length / PIXELS), [0, row], { alpha: strip.coverage });
    row += rows;
  }
  bleed(images.colour);
  return images;
}
