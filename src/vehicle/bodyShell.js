import { CAR } from '../config.js';
import { lerp, smoothstep } from '../core/math.js';
import { cap, curve, loft } from './geometry.js';

export const AXLES = { front: -1.45, rear: 1.42, frontArch: 0.395, rearArch: 0.415 };
export const NOSE_Z = -CAR.length / 2;
export const TAIL_Z = 2.24;

export const halfWidthAt = curve([
  [NOSE_Z, 0.7], [-2.1, 0.9], [-1.75, 0.99], [-1.4, 1.005], [-0.8, 0.92], [-0.2, 0.88],
  [0.4, 0.93], [0.9, 1.01], [1.45, 1.025], [1.9, 1.005], [TAIL_Z, 0.94],
]);
export const crestAt = curve([
  [NOSE_Z, 0.34], [-2.0, 0.54], [-1.45, 0.82], [-0.9, 0.72], [-0.3, 0.65], [0.3, 0.71],
  [0.9, 0.9], [1.4, 0.965], [1.9, 0.89], [TAIL_Z, 0.8],
]);
export const deckAt = curve([
  [NOSE_Z, 0.3], [-2.0, 0.42], [-1.4, 0.54], [-0.7, 0.68], [0, 0.71], [0.8, 0.75],
  [1.4, 0.75], [1.9, 0.75], [TAIL_Z, 0.74],
]);
const sillAt = curve([[NOSE_Z, 0.17], [-2.0, 0.14], [1.75, 0.15], [1.98, 0.3], [TAIL_Z, 0.45]]);
export const crestXAt = (z) => halfWidthAt(z) * 0.74;

const SAMPLES_PER_SEGMENT = 4;
const STATIONS = 64;

const archHeight = (z, centre, radius) => {
  const offset = z - centre;
  return Math.abs(offset) < radius ? CAR.wheelRadius + Math.sqrt(radius ** 2 - offset ** 2) : 0;
};

const lowerEdgeAt = (z) =>
  Math.max(sillAt(z), archHeight(z, AXLES.front, AXLES.frontArch), archHeight(z, AXLES.rear, AXLES.rearArch));

const INTAKE = { from: 0.12, to: 0.93 };
const intakeAt = (z) => Math.exp(-(((z - 0.55) / 0.32) ** 2)) * 0.15;

/** Height of the flank crease; it climbs rearwards to draw the top edge of the side intake. */
function flankHeight(z, lower, crest) {
  const plain = Math.min(0.5, crest - 0.17);
  const intakeTop = lerp(lower + 0.11, crest - 0.14, smoothstep(INTAKE.from, INTAKE.to, z));
  const weight = smoothstep(-0.3, INTAKE.from, z) * (1 - smoothstep(INTAKE.to, INTAKE.to + 0.08, z));
  return lerp(plain, intakeTop, weight);
}

/** Right half of the cross-section, lower edge to centreline. */
function controlPoints(z) {
  const width = halfWidthAt(z);
  const crest = crestAt(z);
  const deck = deckAt(z);
  const lower = lowerEdgeAt(z);
  const intake = intakeAt(z);
  const above = (y, margin) => Math.max(y, lower + margin);
  const skirt = lower > sillAt(z) ? 0.022 : 0.1;
  return [
    [width - 0.07, lower],
    [width - 0.015 - intake * 0.6, above(lower + skirt, 0.012)],
    [width - intake, above(flankHeight(z, lower, crest), 0.024)],
    [width * 0.95 - intake * 0.5, above(crest - 0.085, 0.03)],
    [crestXAt(z), above(crest, 0.04)],
    [width * 0.46, Math.max(deck - 0.015 + (crest - deck) * 0.12, lower + 0.01)],
    [0.2, deck],
    [0, deck],
  ];
}

const catmull = (a, b, c, d, t) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

function halfSection(z) {
  const points = controlPoints(z);
  const at = (i) => points[Math.max(0, Math.min(points.length - 1, i))];
  const half = [];
  for (let i = 0; i < points.length - 1; i++) {
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k++) {
      const t = k / SAMPLES_PER_SEGMENT;
      half.push([0, 1].map((axis) => catmull(at(i - 1)[axis], at(i)[axis], at(i + 1)[axis], at(i + 2)[axis], t)));
    }
  }
  half.push(points.at(-1));
  return half;
}

export function ringAt(z) {
  const half = halfSection(z);
  const mirrored = half.slice(0, -1).reverse().map(([x, y]) => [-x, y, z]);
  return [...half.map(([x, y]) => [x, y, z]), ...mirrored];
}

function stationList() {
  const stations = [];
  for (let i = 0; i <= STATIONS; i++) stations.push(NOSE_Z + ((TAIL_Z - NOSE_Z) * i) / STATIONS);
  for (const [centre, radius] of [[AXLES.front, AXLES.frontArch], [AXLES.rear, AXLES.rearArch]]) {
    for (const edge of [-1, 1]) {
      for (const inset of [-0.004, 0.002, 0.012, 0.035]) stations.push(centre + edge * (radius - inset));
    }
  }
  return stations.sort((a, b) => a - b);
}

export function createBodyShell() {
  const stations = stationList();
  const rings = stations.map(ringAt);
  const segments = rings[0].length - 1;
  const materialAt = (i, j) => {
    const height = Math.min(j, segments - 1 - j) / SAMPLES_PER_SEGMENT;
    const z = stations[i];
    const inIntake = height < 2 && z > INTAKE.from && z < INTAKE.to;
    return height < 1 || inIntake ? 'carbon' : 'paint';
  };
  const shell = loft(rings, materialAt);
  return {
    paint: [shell.paint],
    carbon: [shell.carbon, cap(rings[0], true), cap(rings.at(-1))],
  };
}
