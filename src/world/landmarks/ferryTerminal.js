import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { box, merge, paint } from '../geometry.js';
import { pipe } from '../organic.js';
import { FERRY_BERTH } from './landmarkPlan.js';
import { holdall, person, suitcase } from './people.js';
import { signLetters } from './signLetters.js';
import { lattice } from './structures.js';

const STEEL = { hex: '#7e6a3a', gloss: 0.15 };
const YELLOW = { hex: '#c98f1c', gloss: 0.3, glow: 0.02, photo: 'panels' };
const TEAL = { hex: '#174046', gloss: 0.3, photo: 'panels' };
const WHITE = { hex: '#d6cfbf', gloss: 0.25, photo: 'panels' };
const DARK = { hex: '#1d2224', gloss: 0.3 };
const RUBBER = { hex: '#17181a', photo: 'concrete' };
const CONCRETE = { hex: '#85807a', photo: 'concrete' };
const LAMP = { hex: '#ffd9a0', glow: 1.5 };
const GREEN = { hex: '#3dff8c', glow: 1.3 };
const RED = { hex: '#ff3d22', glow: 1.3 };

const steps = (from, to, count) => Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
const upright = (x, z, from, to, count) => steps(from, to, count).map((y) => [x, y, z]);
const beacon = (x, y, z, look) => paint(new THREE.SphereGeometry(0.17, 10, 8).translate(x, y, z), look);
const rope = (points) => pipe(points, 0.045, { hex: '#b9a27a', photo: 'planks' }, { sides: 5, steps: 12 });

/** Green arrow over an open lane, pointing down at the road. */
const laneArrow = (x, y) => [
  box(1, 1, 0.16, x, y, 0.62, DARK),
  box(0.14, 0.62, 0.05, x, y + 0.06, 0.73, GREEN),
  ...[-1, 1].map((side) => paint(new THREE.BoxGeometry(0.46, 0.14, 0.05).rotateZ(side * 0.8).translate(x + side * 0.14, y - 0.18, 0.73), GREEN)),
];

/** Small white ferry on the sign. */
const pictogram = (x, y) => {
  const hull = new THREE.Shape([[-1.2, 0], [1.2, 0], [0.92, -0.42], [-0.92, -0.42]].map(([along, up]) => new THREE.Vector2(along, up)));
  const white = { hex: '#fff1dc', glow: 0.42 };
  return [
    paint(new THREE.ExtrudeGeometry(hull, { depth: 0.06, bevelEnabled: false }).translate(x, y, 0.57), white),
    box(1.6, 0.28, 0.06, x, y + 0.2, 0.6, white), box(0.9, 0.24, 0.06, x, y + 0.5, 0.6, white), box(0.26, 0.3, 0.06, x + 0.1, y + 0.76, 0.6, white),
    ...[-0.8, 0, 0.8].map((along) => box(0.5, 0.09, 0.06, x + along, y - 0.6, 0.6, white)),
  ];
};

/** Lit gantry across the road, which is the finish line. The driver comes from +z. */
export function terminalGate() {
  const legs = [-10.6, 10.6].flatMap((x) => [
    ...lattice(upright(x, 0, 0.2, 9.4, 6), 0.42, STEEL),
    box(1.5, 0.7, 1.7, x, 0.35, 0, CONCRETE),
    box(1.54, 0.16, 1.74, x, 0.62, 0, YELLOW),
    box(0.1, 6.6, 0.1, x - Math.sign(x) * 0.46, 4.2, 0.46, LAMP),
    beacon(x, 9.85, 0, RED),
  ]);
  const beam = lattice(steps(-11, 11, 14).map((x) => [x, 8.1, 0]), 0.45, STEEL, [[0, 1, 0], [0, 0, 1]]);
  const board = [box(15.6, 2.1, 0.12, 0, 9.5, 0.5, TEAL), ...[-1, 1].map((side) => box(15.7, 0.08, 0.16, 0, 9.5 + side * 1.06, 0.5, { hex: '#fff1dc', glow: 0.3 }))];
  const lamps = steps(-7.2, 7.2, 4).flatMap((x) => [box(0.9, 0.16, 0.4, x, 7.5, 0.1, DARK), box(0.76, 0.05, 0.3, x, 7.41, 0.1, LAMP)]);
  return merge([
    ...legs, ...beam, ...board, ...lamps, ...pictogram(-6.1, 9.45),
    signLetters('FERRY TERMINAL', 0.94, { hex: '#fff1dc', glow: 0.42 }).translate(1.15, 9.5, 0.6),
    ...[-5.4, -1.8, 1.8, 5.4].flatMap((x) => laneArrow(x, 6.9)),
  ]);
}

const PIER = { from: -26.4, to: -50.6, near: 11.5, far: -7.5, height: 0.14 };

function pierDeck() {
  const { from, to, near, far, height } = PIER;
  const [width, length] = [from - to, near - far];
  const [x, z] = [(from + to) / 2, (near + far) / 2];
  const kerb = (alongX) => box(width, 0.28, 0.35, alongX, height + 0.14, near - 0.2, YELLOW);
  const piles = steps(to + 1.6, from - 1.6, 4).flatMap((px) => steps(near - 1.4, far + 1.4, 3).map((pz) => paint(new THREE.CylinderGeometry(0.36, 0.36, 3, 10).translate(px, -1.9, pz), CONCRETE)));
  const lanes = [-31, -35.2, -43.8, -48].flatMap((lane) => steps(near - 2, far + 1, 5).map((pz) => box(0.14, 0.02, 1.8, lane, height + 0.02, pz, WHITE)));
  return [box(width, 0.62, length, x, height - 0.31, z, CONCRETE), kerb(x), box(0.35, 0.28, length, to + 0.18, height + 0.14, z, YELLOW), ...piles, ...lanes];
}

/** Frame that hoists the ramp, with red lamps on its towers. */
function hoist(x, z) {
  const towers = [-6.4, 6.4].flatMap((side) => [
    ...lattice(upright(x + side, z, 0.1, 10, 7), 0.5, YELLOW),
    box(1.5, 0.8, 1.5, x + side, 0.4, z, CONCRETE),
    box(1.1, 2.2, 0.7, x + side, 3, z + 0.2, DARK),
    beacon(x + side, 10.95, z, RED),
    pipe([[x + side * 0.75, 10, z], [x + side * 0.72, 0.6, z - 3.4]], 0.05, DARK, { sides: 4, steps: 1 }),
  ]);
  const beam = lattice(steps(-6.9, 6.9, 9).map((along) => [x + along, 10, z]), 0.5, YELLOW, [[0, 1, 0], [0, 0, 1]]);
  return [...towers, ...beam, ...[-3.4, 0, 3.4].map((along) => box(0.8, 0.1, 0.3, x + along, 9.4, z, LAMP)), ...[-3, 3].flatMap((along) => laneArrow(0, 0).map((part) => part.translate(x + along, 8.7, z)))];
}

/** Shape of someone behind the lit pane. */
const clerk = (x, z) => [
  paint(new THREE.CircleGeometry(0.13, 14).scale(0.85, 1, 1).translate(x, 1.86, z), DARK),
  paint(new THREE.CircleGeometry(0.31, 16, 0, Math.PI).scale(1, 1.25, 1).translate(x, 1.32, z), DARK),
];

/** Ticket booth beside the entrance of the pier. */
function booth(x, z) {
  const window = { hex: '#ffbe78', gloss: 1, glow: 0.2, photo: 'panels' };
  return [
    box(2.4, 1, 2.8, x, 0.6, z, TEAL), box(2.3, 1.15, 2.7, x, 1.68, z, window), box(2.4, 0.3, 2.8, x, 2.4, z, WHITE), box(3.2, 0.16, 3.6, x, 2.63, z, TEAL),
    ...[-1.15, 1.15].flatMap((side) => [-1.35, 0, 1.35].map((along) => box(0.12, 1.2, 0.12, x + side, 1.68, z + along, WHITE))),
    ...clerk(x + 0.3, z + 1.37), box(0.42, 0.56, 0.02, x - 0.72, 1.72, z + 1.36, WHITE), box(2.1, 0.05, 0.03, x, 1.3, z + 1.36, DARK), box(2.1, 0.16, 0.03, x, 2.18, z + 1.36, DARK),
    box(3, 0.95, 0.1, x, 3.25, z + 1.4, TEAL), signLetters('FERRY', 0.58, { hex: '#fff1dc', glow: 0.16 }).translate(x, 3.25, z + 1.48),
  ];
}

const barrier = (x, z) => [
  box(0.5, 1.1, 0.5, x, 0.65, z, YELLOW),
  ...steps(0, 4.5, 5).map((along, i) => paint(new THREE.BoxGeometry(0.12, 0.92, 0.06).translate(0, 0.4 + along, 0).rotateZ(0.22).translate(x, 1, z), i % 2 ? WHITE : { hex: '#b3341f', gloss: 0.2 })),
];

const mast = (x, z) => [
  pipe([[x, 0, z], [x, 8.4, z]], 0.1, DARK, { sides: 7, steps: 1 }),
  box(2.2, 0.1, 0.16, x, 8.4, z, DARK),
  ...[-0.95, 0.95].map((side) => box(0.5, 0.1, 0.34, x + side, 8.32, z, LAMP)),
];

/** Piles that keep the ship off the ramp, tied together under a lit cap. */
const dolphin = (x, z) => [
  ...[[0, 0.5], [0.45, -0.3], [-0.45, -0.3]].map(([dx, dz]) => paint(new THREE.CylinderGeometry(0.3, 0.34, 5.2, 10).translate(x + dx, -0.2, z + dz), STEEL)),
  paint(new THREE.CylinderGeometry(0.95, 0.95, 0.5, 14).translate(x, 2.5, z), YELLOW),
  beacon(x, 2.95, z, LAMP),
];

function moorings() {
  const { ahead, x } = FERRY_BERTH;
  const fenders = steps(-16, -98, 10).map((z) => paint(new THREE.CylinderGeometry(0.62, 0.62, 1.9, 12).translate(-27.2, -0.55, z), RUBBER));
  const line = (z, quayZ, shipX) => rope([[shipX, 1.35, z], [(shipX - 25.6) / 2, 0.55, (z + quayZ) / 2], [-25.6, 0.5, quayZ]]);
  const bow = -ahead;
  return [
    ...fenders,
    line(bow + 42, bow + 47, x + 5.7), line(bow + 41.6, bow + 33, x + 5.7), line(bow - 42, bow - 48, x + 5.7), line(bow - 41.6, bow - 32, x + 5.7),
    ...dolphin(x + 12.2, -10.4), ...dolphin(x - 12.2, -10.4),
  ];
}

/** The last ones in front of the booth, with what they could carry. */
function waitingPeople() {
  const random = createRandom(17);
  const stand = (x, z, yaw, options) => person(random, options).rotateY(yaw).translate(x, 0.1, z);
  const drop = (thing, x, z) => thing(random).rotateY(random() * 6).translate(x, 0.1, z);
  return [
    stand(-20.6, 9.2, 0.9, { right: 'waving' }), stand(-19.9, 8.7, -2.2, { left: 'holding' }), stand(-19.35, 8.4, -2.5, { right: 'holding', size: 0.66 }),
    stand(-22, 7.3, -1.9, {}), stand(-18, 6.1, -2.4, {}), stand(-17.3, 5.6, 0.7, { left: 'waving' }), stand(-22.9, 5.2, 2.9, { left: 'leaning' }),
    drop(suitcase, -21.4, 9), drop(suitcase, -21.1, 8.5), drop(holdall, -19, 7.8), drop(suitcase, -17.6, 6.6), drop(holdall, -22.5, 7.7), drop(suitcase, -23.4, 5.6),
  ];
}

/** Pier beside the quay with the ramp to the ferry. The road runs along x = 0. */
export const ferryPier = () => merge([
  ...pierDeck(), ...hoist(FERRY_BERTH.x, -6.6), ...booth(-22.6, 11.6), ...waitingPeople(), ...barrier(-27.2, 9.6), ...barrier(-27.2, -5.6),
  ...mast(-28.6, 10.4), ...mast(-49.4, 10.4), ...mast(-24.8, -14), ...moorings(),
]);
