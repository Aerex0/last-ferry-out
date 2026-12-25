import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { box, merge, paint } from '../geometry.js';
import { fracturedStone, pipe } from '../organic.js';
import { lettering } from './lettering.js';
import { beam, bothSides, copiesOf, ready, repeat, turned } from './parts.js';

const WHITE = { hex: '#e4dcc8', photo: 'panels' };
const TEAL = { hex: '#2f6f73', photo: 'panels' };
const ORANGE = { hex: '#d8702a', photo: 'panels' };
const STEEL = { hex: '#8f8c84', photo: 'metal' };
const RUST = { hex: '#7b5a44', photo: 'rust' };
const CONCRETE = { hex: '#b7ab97', photo: 'concrete' };
const BROKEN = { hex: '#a99c87', photo: 'concreteBroken' };
const PANE = { hex: '#161d20', gloss: 0.9 };
const DARK = '#1b1a18';
const LIT = { hex: '#ffd9a0', glow: 0.7 };
/** The canopy, 20 m along the road and 11 m across. */
const ROOF = { width: 20, depth: 11, thick: 0.95 };

/** The canopy with its striped edge and the ribs and lamps under it, around its middle; its underside is at y 0. */
function canopy() {
  const { width, depth, thick } = ROOF;
  const band = (low, height, look) => [
    ...bothSides((side) => box(width + 0.06, height, 0.08, 0, low + height / 2, side * (depth / 2 + 0.01), look)), ...bothSides((side) => box(0.08, height, depth + 0.06, side * (width / 2 + 0.01), low + height / 2, 0, look)),
  ];
  const name = () => lettering('SOLVANE', 0.6, { hex: '#f6ecd6', photo: 'panels' }, { weight: 0.2, gap: 0.3, depth: 0.08 });
  return [
    box(width, thick, depth, 0, thick / 2, 0, WHITE), ...band(0, 0.24, ORANGE), ...band(0.24, 0.71, TEAL),
    ...name().map((letter) => letter.translate(4, 0.29, depth / 2 + 0.13)), ...name().map((letter) => letter.rotateY(Math.PI / 2).translate(width / 2 + 0.13, 0.29, 0)),
    ...repeat(6, (i) => box(0.16, 0.22, depth - 0.4, (i - 2.5) * 3.3, -0.1, 0, STEEL)), ...repeat(8, (i) => box(1.3, 0.08, 0.34, ((i % 4) - 1.5) * 4.6, -0.04, i < 4 ? -2.6 : 2.6, i === 2 || i === 5 ? LIT : '#57544c')),
  ];
}

/** One end has come down on the pumps, the other still rests on its columns. */
const fallenCanopy = () => canopy().map((part) => part.rotateX(-0.07).rotateZ(0.255).translate(1.4, 2.95, 0.3));

const columns = () => [
  ...bothSides((side) => turned([[0.42, 0], [0.42, 0.9], [0.3, 0.95], [0.3, 5.1]], 10, WHITE).translate(7, 0, side * 2.8)),
  ...bothSides((side) => turned([[0.42, 0], [0.42, 0.9], [0.3, 0.95], [0.3, side > 0 ? 1.7 : 2.4]], 10, WHITE).rotateZ(side * 0.12).translate(-6.2, 0, side * 2.8)),
  paint(new THREE.CylinderGeometry(0.3, 0.3, 3.2, 10).rotateZ(1.42).translate(-8.9, 0.35, 4), WHITE),
];

/** A fuel pump on its feet. */
const pump = () => merge([
  box(0.9, 1.9, 0.55, 0, 1.15, 0, WHITE), box(0.94, 0.42, 0.59, 0, 1.95, 0, ORANGE), box(0.66, 0.42, 0.6, 0, 1.5, 0, PANE), box(0.92, 0.3, 0.57, 0, 0.35, 0, TEAL),
  ...bothSides((side) => [box(0.12, 0.34, 0.2, side * 0.5, 1.2, 0, DARK), pipe([[side * 0.5, 1.3, 0.1], [side * 0.72, 0.7, 0.16], [side * 0.62, 0.35, 0.2], [side * 0.5, 0.9, 0.24]], 0.025, DARK, { sides: 4, steps: 8 })]),
]);

const pumps = () => [
  ...bothSides((side) => box(9, 0.2, 1.4, 1, 0.1, side * 2.8, CONCRETE)),
  copiesOf(pump(), [{ x: 3.8, y: 0.15, z: -2.8 }, { x: 3.8, y: 0.15, z: 2.8 }, { x: -0.4, y: 0.15, z: -2.8, roll: -0.14 }, { x: -1.6, y: 0.5, z: 5.4, roll: -1.5, yaw: 0.7 }]),
];

/** The shop behind the pumps with a lit window, a sign and shelves that fell over. */
function shop() {
  const [width, height, front] = [15, 3.7, -9.5];
  return [
    box(width, height, 7, 0, height / 2, front - 3.6, WHITE), box(width + 0.8, 0.8, 8, 0, height + 0.2, front - 3.4, TEAL), box(width + 0.84, 0.2, 8.04, 0, height - 0.2, front - 3.4, ORANGE),
    ...repeat(5, (i) => [box(2.4, 2.3, 0.06, (i - 2) * 2.75, 1.65, front - 0.08, i === 1 ? LIT : PANE), box(0.12, 2.4, 0.14, (i - 2) * 2.75 - 1.3, 1.65, front - 0.05, STEEL)]),
    box(width - 0.6, 0.45, 0.12, 0, 0.3, front - 0.04, TEAL), box(1.3, 0.8, 0.9, 5, 0.4, front + 0.8, ORANGE), box(1.1, 1.8, 0.8, 6.6, 0.9, front + 0.7, { hex: '#b43a2c', photo: 'panels' }),
    ...repeat(4, (i) => box(0.5, 0.42, 0.4, -5.6 + i * 0.56, 0.22 + (i % 2) * 0.4, front + 0.7, i % 2 ? RUST : ORANGE)), box(1.8, 0.8, 1.2, 3.6, height + 1, front - 4, STEEL), box(1.1, 0.6, 1, -4, height + 0.9, front - 5, STEEL),
  ];
}

/** The tall sign by the road: the oil company's sun over a board with prices. */
function pylon() {
  const rays = repeat(12, (i) => box(0.26, 0.85, 0.12, 0, 1.9, 0, ORANGE).rotateZ((i / 12) * Math.PI * 2));
  const sun = [paint(new THREE.CylinderGeometry(1.25, 1.25, 0.34, 24).rotateX(Math.PI / 2), { hex: '#f0a63a', glow: 0.22 }), ...rays];
  return [
    ...bothSides((side) => box(0.24, 11, 0.24, side * 1.5, 5.5, 0, STEEL)), ...sun.map((part) => part.translate(0, 12.6, 0)),
    box(3.6, 1.2, 0.4, 0, 9.4, 0, TEAL), ...lettering('SOLVANE', 0.52, { hex: '#f6ecd6', photo: 'panels' }, { weight: 0.2, gap: 0.26 }).map((letter) => letter.translate(0, 9.14, 0.22)),
    ...repeat(3, (i) => [box(3.2, 0.9, 0.3, 0, 8 - i * 1.05, 0, i === 2 ? '#3a3a36' : WHITE), ...repeat(3, (digit) => box(0.36, 0.56, 0.05, 0.1 + digit * 0.52, 8 - i * 1.05, 0.17, i === 1 ? { hex: '#ff8a3a', glow: 0.4 } : DARK))]),
  ].map((part) => part.rotateZ(-0.07).rotateY(0.95).translate(12.6, -0.1, 6.6));
}

const wreckage = (random) => [
  ...repeat(20, () => {
    const size = [0.4 + random() * 1.2, 0.3 + random() * 0.4, 0.4 + random() * 1.1];
    return paint(fracturedStone(random, size, 9).translate(-5 - random() * 7, 0.12, (random() - 0.5) * 11), random() < 0.4 ? WHITE : BROKEN);
  }),
  ...repeat(7, () => beam([-4 - random() * 7, 0.1 + random() * 0.6, -5 + random() * 10], [-6 - random() * 6, 0.2 + random() * 1.6, -5 + random() * 10], 0.12, RUST)),
  ...repeat(3, (i) => paint(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 12).rotateX(i ? Math.PI / 2 : 0).rotateY(i).translate(7.4 + i * 0.9, i ? 0.3 : 0.45, 6 - i * 0.8), i === 1 ? ORANGE : RUST)),
];

/** A petrol station whose canopy has come down; it faces +z, the road runs past there along x. */
export const petrolStation = () => ready(merge([...fallenCanopy(), ...columns(), ...pumps(), ...shop(), ...pylon(), ...wreckage(createRandom(41))]));
