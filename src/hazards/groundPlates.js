import { createRandom, lerp, smoothstep } from '../core/math.js';

/** The pattern of plates repeats along the road and reaches `half` from its middle, in metres. */
export const PATTERN = { length: 20, half: 12.8 };
/** The side of the car never comes further out than this, and nothing beside the road comes loose further in. */
export const INNER_EDGE = 7.66;
const KERB = { from: 7.6, to: 7.75, height: 0.14 };
/** The strips of ground: where they lie, how far apart the middles of their plates are, and up to where these can come loose. */
export const STRIPS = {
  left: { from: -13.6, to: -INNER_EDGE, room: [1.2, 3.3], loose: [-11.8, 0], rears: 0.45, seed: 5 },
  road: { from: -INNER_EDGE, to: INNER_EDGE, room: [1.5, 3.6], loose: [-9, 9], rears: 0.2, seed: 23 },
  right: { from: INNER_EDGE, to: 13.6, room: [1.2, 3.3], loose: [0, 11.8], rears: 0.45, seed: 12 },
};
/** Plates of the road hang together in blocks, so that a few main cracks run between them: how far apart these are, and how much longer than wide. */
const BLOCKS = { room: [3.6, 7.5], stretched: 1.7, seed: 61 };
const LONGEST_SIDE = 0.3;
const TRIES = 2600;
/** Smaller plates than this many metres across do not stand up on an edge. */
const REARING_SIZE = 1.5;

const between = ([from, to], t) => lerp(from, to, t);

/** Height of the unbroken ground: the road, the kerb and the pavement. */
export const groundAt = (x) => KERB.height * Math.min(1, Math.max(0, (Math.abs(x) - KERB.from) / (KERB.to - KERB.from)));

/** Metres along the road from b to a by the shorter way round the pattern. */
const alongFrom = (a, b) => ((((a - b) % PATTERN.length) + 1.5 * PATTERN.length) % PATTERN.length) - PATTERN.length / 2;
const nearestTo = ({ x, s }, all, stretched = 1) => {
  const away = (other) => Math.hypot(other.x - x, alongFrom(other.s, s) / stretched);
  return all.reduce((nearest, other) => (away(other) < away(nearest) ? other : nearest));
};

function scatter(random, { from, to, room, stretched = 1 }) {
  const middles = [];
  for (let i = 0; i < TRIES; i++) {
    const next = { x: lerp(from, to, random()), s: random() * PATTERN.length, room: between(room, random() ** 1.3) };
    const isFree = middles.every((other) => Math.hypot(next.x - other.x, alongFrom(next.s, other.s) / stretched) > (next.room + other.room) / 2);
    if (isFree) middles.push(next);
  }
  return middles;
}

const createBlocks = () =>
  scatter(createRandom(BLOCKS.seed), { ...STRIPS.road, ...BLOCKS }).map(({ x, s }, i) => ({ number: i + 1, x, s }));

/** The part of a convex outline that lies nearer to `a` than to `b`. */
function cutAway(outline, a, b) {
  const [nx, ns] = [b.x - a.x, b.s - a.s];
  const limit = (nx * (a.x + b.x) + ns * (a.s + b.s)) / 2;
  const beyond = ({ x, s }) => nx * x + ns * s - limit;
  return outline.flatMap((corner, i) => {
    const next = outline[(i + 1) % outline.length];
    const [here, there] = [beyond(corner), beyond(next)];
    const kept = here <= 0 ? [corner] : [];
    if (here <= 0 === there <= 0) return kept;
    const t = here / (here - there);
    return [...kept, { x: lerp(corner.x, next.x, t), s: lerp(corner.s, next.s, t) }];
  });
}

/** Makes straight borders ragged; it repeats with the pattern and moves neighbours alike, so that they still fit together. */
function tear({ x, s }, { from, to }) {
  const turn = (2 * Math.PI * s) / PATTERN.length;
  const free = smoothstep(0, 0.5, Math.min(x - from, to - x));
  const shift = (a, b) => 0.07 * Math.sin(7 * turn + a * x + b) + 0.045 * Math.sin(61 * turn - 23 * x + a) + 0.035 * Math.sin(149 * turn + 41 * x + b);
  return { x: x + free * shift(1.3, 1), s: s + shift(-1.7, 4) };
}

/** Outline of one plate: corners at most LONGEST_SIDE apart, against the clock with the road running up the page. */
function outlineOf(middle, middles, strip) {
  let outline = [
    { x: strip.from, s: middle.s - 6 }, { x: strip.to, s: middle.s - 6 },
    { x: strip.to, s: middle.s + 6 }, { x: strip.from, s: middle.s + 6 },
  ];
  for (const other of middles) {
    for (const shift of [-PATTERN.length, 0, PATTERN.length]) {
      if (other === middle && shift === 0) continue;
      if (Math.abs(other.s + shift - middle.s) < 8) outline = cutAway(outline, middle, { x: other.x, s: other.s + shift });
    }
  }
  return outline.flatMap((corner, i) => {
    const next = outline[(i + 1) % outline.length];
    const steps = Math.max(1, Math.round(Math.hypot(next.x - corner.x, next.s - corner.s) / LONGEST_SIDE));
    return Array.from({ length: steps }, (_, step) => tear({ x: lerp(corner.x, next.x, step / steps), s: lerp(corner.s, next.s, step / steps) }, strip));
  });
}

/** Metres from the middle of a plate to its edge in the direction of the angle `towards`. */
function reachOf({ x, s }, outline, towards) {
  const [dx, ds] = [Math.cos(towards), Math.sin(towards)];
  return Math.max(...outline.map((corner) => (corner.x - x) * dx + (corner.s - s) * ds));
}

/**
 * What a loose plate does. `leap`: how fast it jumps in m/s, `rest`: where it comes to rest below the surface, `tip`: how far
 * it turns in radians, `towards`: the side that comes up, and `reach`: how far away the edge is on which it stands up, 0 if it does not.
 */
function moveOf(random, middle, outline, { rears }) {
  const towards = random() * Math.PI * 2;
  const reach = reachOf(middle, outline, towards + Math.PI);
  if (reach > REARING_SIZE / 2 && random() < rears) {
    return { leap: 0, rest: -lerp(1.3, 2.4, random()), tip: lerp(0.85, 1.4, random()), towards, reach };
  }
  const stands = random() < 0.3;
  const leap = lerp(1.2, 4.2, random() ** 1.6);
  const rest = stands ? lerp(-0.12, 0.16, random()) : -lerp(0.5, 1.7, random());
  return { leap, rest, tip: stands ? lerp(0.16, 0.5, random()) : lerp(0.3, 1.1, random()), towards, reach: 0 };
}

/** The block a plate belongs to, by the copy of its middle that lies next to the plate. */
function blockOf(middle, blocks) {
  const { number, x, s } = nearestTo(middle, blocks, BLOCKS.stretched);
  return { number, x, s: middle.s + alongFrom(s, middle.s) };
}

/** Metres along the road as the picture of the pattern can hold them, and never on the border of two repeats. */
const rounded = (s) => ((Math.floor((s / PATTERN.length) * 255) + 0.5) / 255) * PATTERN.length;

/** All plates of one strip. */
function breakUp(strip, firstNumber, blocks) {
  const random = createRandom(strip.seed);
  const middles = scatter(random, strip);
  return middles.map((middle, i) => {
    const outline = outlineOf(middle, middles, strip);
    return {
      number: firstNumber + i,
      x: middle.x,
      s: rounded(middle.s),
      isLoose: middle.x > strip.loose[0] && middle.x < strip.loose[1],
      thickness: lerp(0.26, 0.5, random()),
      block: blockOf(middle, blocks),
      outline,
      ...moveOf(random, middle, outline, strip),
    };
  });
}

/** The plate of a strip on which something at this place stands. */
export const plateAt = (plates, x, s) => nearestTo({ x, s }, plates);

/** One repeat of the pattern: a list of plates for each strip, with outlines of { x, s } in metres. Every plate has its own number from 1 on. */
export function createPlates() {
  const blocks = createBlocks();
  let count = 1;
  return Object.fromEntries(Object.entries(STRIPS).map(([name, strip]) => {
    const plates = breakUp(strip, count, blocks);
    count += plates.length;
    return [name, plates];
  }));
}
