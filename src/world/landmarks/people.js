import * as THREE from 'three';
import { merge, paint } from '../geometry.js';
import { loft, pipe, roundedRing } from '../organic.js';

const JACKETS = ['#7a2f28', '#2f4a63', '#b98a3a', '#4d5a48', '#8d8578', '#3a3d44', '#a65a34', '#c9bfa8'];
const TROUSERS = ['#23262c', '#2c3540', '#3b352e', '#1c1e22'];
const SKIN = ['#c08a68', '#8a5a40', '#d8ab88', '#6a4632'];
const HAIR = ['#1d1714', '#3a271b', '#6b5a4a', '#141414'];
const BAGS = ['#8a3326', '#27424d', '#a8842f', '#33363a'];

/** Elbow and hand of an arm, in metres off the middle, above the ground and in front. */
const ARMS = {
  resting: [[0.27, 1.14, -0.01], [0.27, 0.86, 0.09]],
  holding: [[0.25, 1.13, 0.02], [0.32, 0.84, 0.02]],
  leaning: [[0.29, 1.19, 0.06], [0.22, 1.09, 0.36]],
  waving: [[0.4, 1.6, 0.04], [0.56, 1.96, 0.1]],
};

const pick = (random, list) => list[Math.floor(random() * list.length)];

const oval = ([height, across, deep, x = 0, z = 0], sides = 10) =>
  Array.from({ length: sides }, (_, i) => [x + Math.cos((i / sides) * Math.PI * 2) * across, height, z + Math.sin((i / sides) * Math.PI * 2) * deep]);
const body = (rows, lookAt, sides) => loft(rows.map((row) => oval(row, sides)), lookAt);

const leg = (side, step, cloth) => [
  body([[0.07, 0.05, 0.055, side * 0.11, step], [0.3, 0.058, 0.066, side * 0.108, step * 0.8], [0.5, 0.062, 0.07, side * 0.1, step * 0.5 + 0.02], [0.9, 0.09, 0.105, side * 0.085, 0]], () => cloth, 7),
  paint(new THREE.SphereGeometry(1, 8, 5).scale(0.055, 0.05, 0.14).translate(side * 0.115, 0.045, step + 0.05), { hex: '#17181a', gloss: 0.4 }),
];

function arm(side, pose, cloth, skin) {
  const [elbow, hand] = ARMS[pose].map(([x, y, z]) => [side * x, y, z]);
  return [
    pipe([[side * 0.17, 1.41, -0.01], elbow, hand], 0.048, cloth, { sides: 6, steps: 7 }),
    paint(new THREE.SphereGeometry(0.052, 7, 5).translate(...hand), skin),
  ];
}

/** Someone standing at the origin, facing +z. Without `legs` for those behind a parapet. */
export function person(random, { right = 'resting', left = 'resting', size = 0.93 + random() * 0.13, legs = true } = {}) {
  const cloth = { hex: pick(random, JACKETS), photo: 'plaster' };
  const trousers = { hex: pick(random, TROUSERS), photo: 'plaster' };
  const [skin, hair] = [pick(random, SKIN), pick(random, HAIR)];
  const hem = random() < 0.35 ? 0.52 : 0.8;
  const isLongHaired = random() < 0.4;
  const head = body(
    [[1.45, 0.05, 0.055], [1.54, 0.058, 0.062, 0, 0.005], [1.58, 0.075, 0.09, 0, 0.012], [1.66, 0.083, 0.102, 0, 0.008], [1.73, 0.078, 0.095], [1.785, 0.03, 0.04, 0, -0.01]],
    ([, height, deep]) => (height > 1.7 || deep < -0.035 ? hair : skin),
  );
  const step = (random() - 0.5) * 0.16;
  return merge([
    ...(legs ? [...leg(1, step, trousers), ...leg(-1, -step, trousers)] : []),
    body([[hem, hem < 0.6 ? 0.2 : 0.175, 0.14], [0.98, 0.165, 0.122], [1.18, 0.18, 0.125], [1.34, 0.205, 0.128], [1.43, 0.18, 0.1], [1.49, 0.07, 0.07]], () => cloth, 12),
    head,
    ...(isLongHaired ? [body([[1.36, 0.075, 0.03, 0, -0.1], [1.52, 0.085, 0.05, 0, -0.07], [1.72, 0.07, 0.05, 0, -0.04]], () => hair, 8)] : []),
    ...arm(1, right, cloth, skin), ...arm(-1, left, cloth, skin),
  ]).scale(size, size, size);
}

/** Upright case on wheels with its handle drawn out. */
export function suitcase(random) {
  const shell = { hex: pick(random, BAGS), gloss: 0.5, photo: 'panels' };
  const rings = [[-0.13, 0.17], [-0.11, 0.2], [0.11, 0.2], [0.13, 0.17]].map(([z, half]) => roundedRing(z, half, 0.05, 0.05 + half * 3.1, 6, 12));
  return merge([loft(rings, () => shell), pipe([[-0.1, 0.62, -0.1], [-0.1, 0.98, -0.12], [0.1, 0.98, -0.12], [0.1, 0.62, -0.1]], 0.012, '#8d9092', { sides: 4, steps: 9 })]);
}

/** Soft travel bag lying on the ground. */
export const holdall = (random) =>
  loft([[-0.32, 0.1], [-0.28, 0.16], [0, 0.18], [0.28, 0.16], [0.32, 0.1]].map(([z, half]) => roundedRing(z, half, 0, half * 1.9, 3, 10)), () => ({ hex: pick(random, BAGS), photo: 'plaster' }));
