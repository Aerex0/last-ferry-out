import * as THREE from 'three';
import { box, merge, paint } from '../geometry.js';
import { dent, loft, pipe, refine, roundedRing } from '../organic.js';

const WHITE = { hex: '#cfcdc4', gloss: 0.4 };
const RED = { hex: '#a32a1b', gloss: 0.4 };
const GLASS = { hex: '#131b20', gloss: 0.95 };
const HOLLOW = '#060707';
const BLACK = '#1d2022';
const STEEL = '#5b6166';
const YELLOW = '#b98a1c';

/** [along, half width, underside, top, squareness] from the nose over the cabin to the end of the tail boom. */
const HULL = [
  [-2.95, 0.1, 0.98, 1.14, 2], [-2.75, 0.46, 0.74, 1.36, 2.2], [-2.35, 0.74, 0.56, 1.74, 2.4], [-1.8, 0.9, 0.47, 2.12, 2.6], [-1.1, 0.97, 0.43, 2.38, 2.8],
  [-0.3, 0.99, 0.42, 2.48, 3], [0.6, 0.98, 0.43, 2.48, 3], [1.4, 0.88, 0.56, 2.4, 2.8], [2.1, 0.6, 0.95, 2.22, 2.5], [2.8, 0.37, 1.32, 2.08, 2.2], [4.4, 0.26, 1.55, 2.06, 2], [6.5, 0.17, 1.76, 2.08, 2],
];
const COWLING = [[-0.8, 0.16, 2.35, 2.5, 2.4], [-0.5, 0.42, 2.3, 2.76, 3], [0.5, 0.52, 2.3, 2.96, 3], [1.5, 0.46, 2.2, 2.86, 2.8], [2.3, 0.24, 2, 2.46, 2.4]];
const HUB = [0, 3.4, 0.3];

function hullLook([x, y, z]) {
  const isFlank = Math.abs(x) > 0.62;
  if (z < -1.12 && y > 1.22 && Math.abs(x) > 0.07 && Math.abs(z + 1.86) > 0.07) return GLASS;
  if (z < -2.05 && y > 0.7 && y < 1.02 && !isFlank && Math.abs(x) > 0.12) return GLASS;
  if (isFlank && x < 0 && z > 0.12 && z < 1.3 && y > 0.72 && y < 2.2) return HOLLOW;
  if (isFlank && z > -0.92 && z < 1.2 && Math.abs(z - 0.08) > 0.1 && y > 1.38 && y < 2.16) return GLASS;
  if (y < 0.56) return BLACK;
  return y < 1.12 + Math.max(0, z - 0.6) * 0.16 ? RED : WHITE;
}

/** One rotor blade from the hub outwards, sagging by `droop` metres at its tip. */
function blade(yaw, length, droop, isTorn) {
  const steps = 8;
  const rings = Array.from({ length: steps + 1 }, (_, i) => {
    const out = 0.25 + ((length - 0.25) * i) / steps;
    const sink = -droop * (out / length) ** 2;
    const ragged = isTorn && i === steps ? 0.3 : 0;
    return [[-0.17, -0.02], [0.05, -0.03], [0.17, 0], [0.05, 0.03], [-0.17, 0.02]].map(([x, y], corner) => [x, y + sink, out + ragged * Math.sin(corner * 2.4)]);
  });
  return loft(rings, ([, , z]) => (!isTorn && z > length - 0.5 ? YELLOW : BLACK)).rotateY(yaw).translate(...HUB);
}

const rotor = () => [
  pipe([[0, 2.8, 0.3], HUB], 0.075, STEEL, { steps: 1 }),
  paint(new THREE.SphereGeometry(0.25, 12, 8).scale(1, 0.4, 1).translate(...HUB), STEEL),
  ...[0.4, 1.97, 3.54, 5.11].map((yaw) => box(0.12, 0.08, 0.7, 0, 0, 0.32, STEEL).rotateY(yaw).translate(...HUB)),
  ...[-0.16, 0.16].map((x) => pipe([[x, 2.85, 0.3], [x * 1.4, 3.34, 0.3]], 0.022, STEEL, { sides: 5, steps: 1 })),
  blade(0.4, 5.2, 0.8), blade(1.97, 2.1, 0.5, true), blade(3.54, 5.2, 1.1), blade(5.11, 4.6, 2.9),
];

function tail() {
  const shape = new THREE.Shape([[5.65, 1.95], [6.35, 3.4], [6.85, 3.4], [6.62, 1.95], [6.8, 1.2], [6.45, 1.15], [6.1, 1.75]].map(([z, y]) => new THREE.Vector2(-z, y)));
  const fin = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelThickness: 0.025, bevelSize: 0.03, bevelSegments: 1 }).translate(0, 0, -0.025).rotateY(Math.PI / 2);
  const smallBlade = (turn) => box(0.03, 0.92, 0.15, 0.22, 0.46, 0, BLACK).rotateX(turn).translate(0, 2.62, 6.4);
  return [
    paint(fin, RED),
    box(2.2, 0.05, 0.46, 0, 1.96, 5.1, WHITE), box(0.04, 0.5, 0.56, -1.1, 2.02, 5.12, RED), box(0.04, 0.5, 0.56, 1.1, 2.02, 5.12, RED),
    paint(new THREE.CylinderGeometry(0.09, 0.09, 0.3, 10).rotateZ(Math.PI / 2).translate(0.12, 2.62, 6.4), STEEL),
    smallBlade(0.7), smallBlade(0.7 + Math.PI),
  ];
}

const skids = () => [
  ...[-1, 1].flatMap((side) => [
    pipe([[side * 0.95, 0.52, -2.4], [side * 1, 0.2, -2.12], [side * 1.02, 0.1, -1.7], [side * 1.02, 0.1, 0], [side * 1.02, 0.1, 1.7]], 0.045, STEEL, { sides: 8, steps: 14 }),
    box(0.22, 0.03, 0.5, side * 1.02, 0.42, -0.6, BLACK), pipe([[side * 1.02, 0.1, -0.6], [side * 1.02, 0.42, -0.6]], 0.02, STEEL, { sides: 5, steps: 1 }),
  ]),
  ...[-1.05, 0.95].map((z) => pipe([[-1.02, 0.1, z], [-0.8, 0.46, z], [0, 0.58, z], [0.8, 0.46, z], [1.02, 0.1, z]], 0.038, STEEL, { sides: 6, steps: 12 })),
];

/** A rescue helicopter with bent rotor blades, standing on its skids. */
export function helicopter() {
  const hull = loft(refine(HULL, 3).map((row) => roundedRing(...row, 32)), hullLook);
  const cowling = loft(refine(COWLING, 3).map((row) => roundedRing(...row, 18)), ([x, y, z]) => (Math.abs(x) > 0.3 && z > -0.25 && z < 0.35 && y > 2.45 ? BLACK : WHITE));
  return merge([
    dent(hull, 0.022, 3),
    dent(cowling, 0.015, 6),
    pipe([[0, 2.72, 1.5], [0.05, 2.9, 1.95], [0.1, 2.98, 2.3]], 0.14, '#2a2320', { sides: 10, steps: 6 }),
    paint(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 12).translate(0, 0.42, -1.7), { hex: '#c9cfd2', gloss: 0.8 }),
    pipe([[0, 2.48, -1], [0.03, 2.95, -0.85]], 0.012, BLACK, { sides: 4, steps: 1 }),
    ...rotor(),
    ...tail(),
    ...skids(),
  ]);
}
