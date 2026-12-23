import { lerp, smoothstep } from '../core/math.js';
import { curve, loft } from './geometry.js';

export const AXLES = { front: -1.45, rear: 1.42 };
export const NOSE_Z = -2.24;
export const TAIL_Z = 2.2;

const STATIONS = 76;
const halfWidthAt = curve([
  [NOSE_Z, 0.8], [-1.95, 0.95], [-1.45, 1.005], [-1.0, 0.965], [-0.3, 0.9], [0.3, 0.92],
  [0.85, 1.0], [1.42, 1.04], [1.85, 1.015], [TAIL_Z, 0.95],
]);
const creaseAt = curve([
  [NOSE_Z, 0.3], [-1.9, 0.5], [-1.45, 0.66], [-0.9, 0.61], [-0.2, 0.57], [0.6, 0.64], [1.42, 0.74], [TAIL_Z, 0.735],
]);
const crestAt = curve([
  [NOSE_Z, 0.37], [-1.95, 0.64], [-1.65, 0.815], [-1.45, 0.845], [-1.2, 0.82], [-0.8, 0.735], [-0.4, 0.69], [0.2, 0.71],
  [0.8, 0.86], [1.35, 0.945], [1.8, 0.9], [TAIL_Z, 0.86],
]);
const deckAt = curve([
  [NOSE_Z, 0.39], [-1.9, 0.5], [-1.4, 0.59], [-0.8, 0.65], [0, 0.68], [0.9, 0.76], [1.6, 0.79], [1.9, 0.81], [TAIL_Z, 0.85],
]);
const deckEdgeAt = curve([[NOSE_Z, 0.26], [-1.6, 0.38], [-0.8, 0.5], [0.4, 0.55], [1.5, 0.52], [TAIL_Z, 0.58]]);
const sillAt = curve([[NOSE_Z, 0.17], [-1.9, 0.15], [1.7, 0.16], [1.95, 0.28], [TAIL_Z, 0.4]]);
const hollowAt = curve([[-1.3, 0], [-0.7, 0.045], [0.1, 0.075], [0.9, 0.03], [1.2, 0]]);

/** Creased strips of the half cross-section, bottom to centreline, and the slice of texture height each one fills. */
const PATCHES = [
  { samples: 9, from: 0, to: 0.36 },
  { samples: 13, from: 0.36, to: 0.76 },
  { samples: 5, from: 0.76, to: 1 },
];

const DENTS = [
  { x: 0.16, z: -1.35, radiusX: 0.3, radiusZ: 0.2, depth: 0.075 },
  { x: -0.3, z: -1.68, radiusX: 0.2, radiusZ: 0.16, depth: 0.05 },
  { x: 0.8, z: 1.86, radiusX: 0.2, radiusZ: 0.15, depth: 0.045 },
];

/** The nose and tail are bowed in plan, so sections there are not flat. */
const bow = (z, x) => (0.36 * smoothstep(-1.4, NOSE_Z, z) - 0.17 * smoothstep(1.6, TAIL_Z, z)) * x * x;
export const tailZ = (x) => TAIL_Z + bow(TAIL_Z, x);
export const noseZ = (x) => NOSE_Z + bow(NOSE_Z, x);

function controlPoints(z) {
  const width = halfWidthAt(z);
  const crease = creaseAt(z);
  const crest = crestAt(z);
  const deck = deckAt(z);
  const sill = sillAt(z);
  const edge = deckEdgeAt(z);
  const hollow = hollowAt(z);
  return [
    [[width - 0.09, sill], [width - 0.03 - hollow * 0.4, sill + 0.07], [width - 0.02 - hollow, lerp(sill, crease, 0.6)], [width, crease]],
    [
      [width, crease], [width - 0.035, lerp(crease, crest, 0.55)], [width * 0.86, crest],
      [lerp(edge, width * 0.8, 0.45), lerp(deck, crest, 0.45)], [edge, deck],
    ],
    [[edge, deck], [edge * 0.5, deck + 0.014], [0, deck + 0.02]],
  ];
}

const catmull = (a, b, c, d, t) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

function spline(points, samples) {
  const last = points.length - 1;
  const at = (i) => points[Math.max(0, Math.min(last, i))];
  return Array.from({ length: samples + 1 }, (_, k) => {
    const along = (k / samples) * last;
    const i = Math.min(last - 1, Math.floor(along));
    return [0, 1].map((axis) => catmull(at(i - 1)[axis], at(i)[axis], at(i + 1)[axis], at(i + 2)[axis], along - i));
  });
}

/** Adds the share of the strip's length, scaled to its texture slice, as a third value: [x, y, girth]. */
function measure(points, { from, to }) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  return points.map(([x, y], i) => [x, y, lerp(from, to, lengths[i] / lengths.at(-1))]);
}

const halfSection = (z) =>
  controlPoints(z).map((points, i) => measure(spline(points, PATCHES[i].samples), PATCHES[i]));

const shellU = (z) => (z - NOSE_Z) / (TAIL_Z - NOSE_Z);

function locate(section, axis, target) {
  const [first, second] = section[0];
  const outside = axis === 1 ? target <= first[1] : target >= first[0];
  if (outside) return { a: first, b: second, t: 0 };
  for (const strip of section) {
    for (let i = 0; i < strip.length - 1; i++) {
      const span = strip[i + 1][axis] - strip[i][axis];
      const t = (target - strip[i][axis]) / span;
      if (t >= 0 && t <= 1) return { a: strip[i], b: strip[i + 1], t };
    }
  }
  const strip = section.at(-1);
  return { a: strip.at(-2), b: strip.at(-1), t: 1 };
}

function project(z, value, axis) {
  let station = z;
  let hit;
  for (let i = 0; i < 5; i++) {
    const [lower, shoulder, deck] = halfSection(station);
    hit = locate(axis === 1 ? [lower, shoulder] : [shoulder, deck], axis, axis === 1 ? Math.min(value, crestAt(station) - 0.004) : value);
    station = Math.min(TAIL_Z, Math.max(NOSE_Z, z - bow(station, lerp(hit.a[0], hit.b[0], hit.t))));
  }
  const { a, b, t } = hit;
  const [x, y, girth] = a.map((from, i) => lerp(from, b[i], t));
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const normal = [(b[1] - a[1]) / length, (a[0] - b[0]) / length];
  return { position: [x, y, z], normal, uv: [shellU(station), girth] };
}

/** Point of the right flank at (z, y), or of the upper surface at (z, x): { position, normal: [x, y], uv }. */
export const onFlank = (z, y) => project(z, y, 1);
export const onTop = (z, x) => (x < 0 ? mirrorPoint(project(z, -x, 0)) : project(z, x, 0));

const mirrorPoint = ({ position: [x, y, z], normal: [nx, ny], uv }) => ({ position: [-x, y, z], normal: [-nx, ny], uv });

function dent(x, y, z) {
  let drop = 0;
  for (const { x: cx, z: cz, radiusX, radiusZ, depth } of DENTS) {
    const reach = Math.hypot((x - cx) / radiusX, (z - cz) / radiusZ);
    if (reach < 1) drop += depth * (1 - reach) * (0.75 + 0.25 * Math.sin(x * 37 + z * 29));
  }
  return y - drop;
}

function placeRing(points, z, dented) {
  return points.map(([x, y]) => {
    const placedZ = z + bow(z, x);
    return [x, dented ? dent(x, y, placedZ) : y, placedZ];
  });
}

const mirrorHalf = (points) => points.map(([x, y, girth]) => [-x, y, girth]).reverse();

const stationZ = (i) => lerp(NOSE_Z, TAIL_Z, i / STATIONS);

/** Yellow bodywork as crease-separated lofts whose uv covers the unit square per half: nose to tail, sill to centreline. */
export function createShell(dented = false) {
  const sections = Array.from({ length: STATIONS + 1 }, (_, i) => halfSection(stationZ(i)));
  const strips = [
    (section) => section[0],
    (section) => section[1],
    (section) => [...section[2], ...mirrorHalf(section[2]).slice(1)],
    (section) => mirrorHalf(section[1]),
    (section) => mirrorHalf(section[0]),
  ];
  return strips.map((pick) => {
    const rows = sections.map(pick);
    const rings = rows.map((points, i) => placeRing(points, stationZ(i), dented));
    return loft(rings, (i, j) => [i / STATIONS, rows[i][j][2]]);
  });
}

/** Outline of the shell's open end, counter-clockwise seen from +z, starting at the lower right. */
export function endRing(atTail) {
  const z = atTail ? TAIL_Z : NOSE_Z;
  const half = halfSection(z).flatMap((strip, i) => (i === 0 ? strip : strip.slice(1)));
  return placeRing([...half, ...mirrorHalf(half).slice(1)], z, false);
}
