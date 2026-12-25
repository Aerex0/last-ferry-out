import { clamp } from '../core/math.js';

/** The tyres stand here under every body, and the openings above them are this much larger. */
export const AXLES = [-1.36, 1.36];
export const WHEEL_RADIUS = 0.32;
export const ARCH_RADIUS = 0.368;

/** Smooth function through [at, value] keys, worked out beforehand as it is asked for thousands of times. */
export function smoothCurve(keys) {
  const slopes = keys.map((_, i) => {
    const [before, after] = [keys[Math.max(0, i - 1)], keys[Math.min(keys.length - 1, i + 1)]];
    return (after[1] - before[1]) / (after[0] - before[0]);
  });
  const starts = Float64Array.from(keys, ([at]) => at);
  const parts = keys.slice(1).map(([to, end], i) => {
    const [from, start] = keys[i];
    const span = to - from;
    const [leaving, arriving] = [slopes[i] * span, slopes[i + 1] * span];
    return Float64Array.of(from, 1 / span, start, leaving, 3 * (end - start) - 2 * leaving - arriving, 2 * (start - end) + leaving + arriving);
  });
  return (at) => {
    let i = 0;
    while (i < parts.length - 1 && at > starts[i + 1]) i++;
    const part = parts[i];
    const t = clamp((at - part[0]) * part[1], 0, 1);
    return part[2] + t * (part[3] + t * (part[4] + t * part[5]));
  };
}

const STEP = 0.002;
const CLOSE = 1e-5;

/** The larger of two depths, with the edge between them rounded over about `size` metres. */
const roundMax = (a, b, size) => {
  const near = Math.max(size - Math.abs(a - b), 0) / size;
  return Math.max(a, b) + (near * near * size) / 4;
};

/** Follows a line out of a body until it meets the skin. `depth` is how far a point lies outside, negative inside. */
function reachSkin(depth, [x, y, z], [dx, dy, dz]) {
  const depthOn = (t) => depth(x + dx * t, y + dy * t, z + dz * t);
  let before = 0;
  let depthBefore = depthOn(0);
  let t = -depthBefore;
  for (let i = 0; i < 24; i++) {
    const found = depthOn(t);
    if (Math.abs(found) < CLOSE) break;
    const slope = clamp((found - depthBefore) / (t - before || CLOSE), 0.25, 1.5);
    before = t;
    depthBefore = found;
    t -= found / slope;
  }
  return [x + dx * t, y + dy * t, z + dz * t];
}

function normalOf(depth, [x, y, z]) {
  const normal = [
    x < STEP ? 0 : depth(x + STEP, y, z) - depth(x - STEP, y, z),
    depth(x, y + STEP, z) - depth(x, y - STEP, z),
    depth(x, y, z + STEP) - depth(x, y, z - STEP),
  ];
  const length = Math.hypot(...normal) || 1;
  return normal.map((value) => value / length);
}

const skinOf = (depth) => ({
  reach: (from, direction) => reachSkin(depth, from, direction),
  normal: (point) => normalOf(depth, point),
});

const curvesOf = (blueprint) =>
  Object.fromEntries(Object.entries(blueprint).map(([name, value]) => [name, Array.isArray(value) ? smoothCurve(value) : value]));

/** The two round-edged solids that make a car body, see carBlueprints.js: `lower` up to the windows, and the `cabin` on it. */
export function createShell(blueprint) {
  const { deck, crown, nose, tail, half, bow, corner, door, crease, shoulder, windscreen, rearScreen, glass, taper, screenBow, roof, roofCrown, pillar, rail } = curvesOf(blueprint);
  const creaseAt = smoothCurve(crease.height);
  const deckAt = (x, z) => deck(z) - crown(z) * (x / 0.85) ** 2;
  const roofAt = (x, z) => roof(z) - roofCrown * x * x;

  const lower = (x, y, z) => {
    const fold = (y - creaseAt(z)) / 0.042;
    const side = x - half(z) + door(y) - crease.size / (1 + fold * fold);
    const front = nose(y) + bow.nose * x * x - z;
    const rear = z - tail(y) + bow.tail * x * x;
    const wall = front > rear ? roundMax(side, front, corner.nose) : roundMax(side, rear, corner.tail);
    return roundMax(wall, y - deckAt(x, z), shoulder(z));
  };

  const cabin = (x, y, z) => {
    const along = z - 0.2;
    const side = (x - glass(y) + (along < 0 ? taper.front : taper.rear) * along * along) * 0.92;
    const front = (windscreen(y) + screenBow.front * x * x - z) * 0.48;
    const rear = (z - rearScreen(y) + screenBow.rear * x * x) * 0.52;
    return roundMax(roundMax(side, Math.max(front, rear), pillar), y - roofAt(x, z), rail);
  };

  return { lower: skinOf(lower), cabin: skinOf(cabin), deckAt, roofAt };
}

/** Height of the edge of the wheel openings, 0 between them. */
export function archTop(z) {
  const along = Math.min(...AXLES.map((axle) => Math.abs(z - axle)));
  return along <= ARCH_RADIUS ? WHEEL_RADIUS + Math.sqrt(ARCH_RADIUS ** 2 - along ** 2) : 0;
}
