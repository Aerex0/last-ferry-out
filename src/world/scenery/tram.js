import * as THREE from 'three';
import { box, merge, paint } from '../geometry.js';
import { ironPost, loft, pipe } from '../organic.js';
import { RAILS } from '../roadLayout.js';

const TEAL = { hex: '#1d5a5e', gloss: 0.35 };
const CREAM = { hex: '#cbbf9f', gloss: 0.3 };
const COPPER = { hex: '#a4552a', gloss: 0.4 };
const DARK = { hex: '#16191b', gloss: 0.2 };
const GLASS = { hex: '#141b1f', gloss: 0.95 };
const CEILING = { hex: '#ffe2b0', gloss: 0.5, glow: 0.4 };
const CABIN = { hex: '#7a5836', gloss: 0.8, glow: 0.16 };
const SEATS = { hex: '#4a2a1c', gloss: 0.8, glow: 0.05 };
const CUSHION = { hex: '#6e1f1c', gloss: 0.7, glow: 0.03 };
const STEEL = { hex: '#33403c', gloss: 0.15 };
const IRON = '#3a3d37';

/** Half a cross-section of the body from the sill to the ridge of the roof: [across, up]. */
const SECTION = [[1.02, 0.34], [1.18, 0.5], [1.22, 1.32], [1.22, 1.42], [1.21, 1.56], [1.19, 1.98], [1.16, 2.38], [1.14, 2.56], [1.08, 2.76], [0.8, 3.02], [0.35, 3.12]];
const WINDOW = { first: -4.72, pitch: 1.42, pane: 1.24, count: 7 };
const BODY = 5.2;
/** The rounded ends: [along, width, height]. */
const NOSE = [[BODY, 1, 1], [5.55, 0.97, 0.995], [5.82, 0.87, 0.975], [5.96, 0.7, 0.94]];

/** Height of the contact wires, and how far from the middle of the road their poles stand. */
export const TRAM_LINE = { wire: 9.25, pole: 12.4 };

const windowAt = (z) => {
  const along = (z - WINDOW.first) / WINDOW.pitch;
  return along >= 0 && along < WINDOW.count && (along % 1) * WINDOW.pitch < WINDOW.pane;
};

function bodyLook([, y, z]) {
  const isNose = Math.abs(z) > BODY;
  if (y > 2.62) return y > 2.9 ? { hex: '#8f8a7a', gloss: 0.1 } : CREAM;
  if (y > 1.52) {
    if (isNose) return GLASS;
    if (!windowAt(z)) return CREAM;
    return y > 2.38 ? CEILING : y > 1.98 ? CABIN : SEATS;
  }
  return y > 1.35 ? COPPER : TEAL;
}

/** A tram of the city's own line, 12 m long, its lights still on. */
export function tram() {
  const panes = Array.from({ length: WINDOW.count }, (_, i) => WINDOW.first + i * WINDOW.pitch).flatMap((z) => [z, z + WINDOW.pane]);
  const stations = [...NOSE.map(([z, width, height]) => [-z, width, height]).reverse(), ...panes.map((z) => [z, 1, 1]), ...NOSE];
  const rings = stations.map(([z, width, height]) => {
    const half = SECTION.map(([x, y]) => [x * width, 0.34 + (y - 0.34) * height, z]);
    return [...half, ...half.map(([x, y]) => [-x, y, z]).reverse()];
  });
  const arm = (side) => pipe([[side * 0.5, 3.1, -0.9], [side * 0.42, 3.75, 0.5], [side * 0.5, 4.4, -0.5]], 0.03, STEEL, { sides: 5, steps: 8 });
  const ends = [-1, 1].flatMap((end) => [
    ...[-0.62, 0.62].map((x) => paint(new THREE.SphereGeometry(0.13, 10, 8).scale(1, 1, 0.5).translate(x, 0.86, end * 5.86), end > 0 ? { hex: '#ff3a1c', glow: 0.5 } : { hex: '#fff1d0', glow: 1.2 })),
    box(1.5, 0.24, 0.12, 0, 0.42, end * 5.86, DARK),
    box(1.12, 0.26, 0.1, 0, 2.72, end * 5.72, { hex: '#ff9a2e', glow: 0.5 }),
  ]);
  const bogies = [-3.1, 3.1].flatMap((z) => [
    box(1.9, 0.34, 2.3, 0, 0.3, z, DARK),
    ...[-0.75, 0.75].flatMap((offset) => [-0.86, 0.86].map((x) => paint(new THREE.CylinderGeometry(0.33, 0.33, 0.12, 14).rotateZ(Math.PI / 2).translate(x, 0.33, z + offset), { hex: '#5b4a3e', photo: 'rust' }))),
  ]);
  const seats = Array.from({ length: WINDOW.count }, (_, i) => WINDOW.first + i * WINDOW.pitch).flatMap((z) =>
    [0.3, 0.92].flatMap((share) => [-1, 1].map((side) => box(0.03, 0.62, 0.44, side * 1.2, 1.84, z + share, CUSHION))));
  const front = [
    box(0.07, 1.02, 0.05, 0, 2.06, -5.99, DARK),
    ...[-0.4, 0.4].map((x) => box(0.025, 0.6, 0.03, x, 1.84, -6, DARK).rotateZ(x * 0.3)),
    box(1.5, 0.07, 0.05, 0, 1.36, -5.97, { hex: '#d9d2bd', gloss: 0.6 }),
  ];
  const doors = [-1.75, 2.51].flatMap((z) => [-1, 1].map((side) => box(0.03, 2.1, 0.05, side * 1.225, 1.42, z, DARK)));
  return merge([
    loft(rings, bodyLook), ...ends, ...bogies, ...doors, ...seats, ...front,
    box(1.5, 0.3, 2.6, 0, 3.22, 2.7, { hex: '#7d7a70' }),
    arm(-1), arm(1), box(1.5, 0.05, 0.3, 0, 4.42, -0.5, STEEL),
  ]);
}

/** A pole and the wire that holds the line from it, as far as the middle of the road at -x. */
export function tramPole() {
  const { pole, wire } = TRAM_LINE;
  const top = 10.7;
  return merge([
    paint(ironPost([[0.34, 0], [0.34, 0.1], [0.25, 0.16], [0.22, 1], [0.27, 1.04], [0.27, 1.12], [0.17, 1.2], [0.15, 3.3], [0.19, 3.33], [0.19, 3.41], [0.14, 3.46], [0.09, top]]), IRON),
    paint(new THREE.SphereGeometry(0.15, 9, 7).translate(0, top + 0.1, 0), COPPER),
    pipe([[0, top - 0.25, 0], [6 - pole, 10.02, 0], [-pole, 9.86, 0]], 0.018, DARK, { sides: 4, steps: 8 }),
    pipe([[RAILS.track - pole, 9.88, 0], [RAILS.track - pole, wire, 0]], 0.014, DARK, { sides: 4, steps: 1 }),
    paint(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 7).rotateZ(Math.PI / 2).translate(-0.9, 10.35, 0), '#8a3b22'),
  ]);
}

/** Both contact wires over 15 m of road. */
export const tramWires = () =>
  merge([-1, 1].map((side) => box(0.03, 0.035, 15.1, side * RAILS.track, TRAM_LINE.wire, 0, DARK)));

/** The end of a snapped wire: it hangs from a pole at the origin and curls on the paving. */
export const looseWire = () =>
  merge([
    pipe([[0, 10.3, 0], [-0.7, 7.4, 0.9], [-0.9, 3.6, 1.4], [-0.75, 0.9, 1.7], [-0.2, 0.12, 2.3], [0.7, 0.1, 2.7], [0.6, 0.12, 3.6]], 0.018, DARK, { sides: 4, steps: 26 }),
    paint(new THREE.SphereGeometry(0.05, 6, 5).translate(0.6, 0.14, 3.62), { hex: '#bfe4ff', glow: 1.6 }),
  ]);
