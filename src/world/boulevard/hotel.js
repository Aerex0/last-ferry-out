import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { box, merge, natural, paint } from '../geometry.js';
import { fracturedStone, pipe } from '../organic.js';
import { arcadeBay, BAY, blind, FADED, FLOOR, GROUND, IRON, PINK, roofBay, STAINED, TRIM, windowBay } from './hotelWalls.js';
import { lettering } from './lettering.js';
import { beam, board, bothSides, copiesOf, letterFrame, ready, repeat, turned } from './parts.js';

const FLOORS = 4;
const TOP = GROUND + FLOORS * FLOOR;
/** Bays of a wing, and half the width of the middle of the front, which stands forward. */
const BAYS = 5;
const MIDDLE = 5.4;
const DEPTH = 15.1;
const END = MIDDLE + BAYS * BAY + 3.6;
const TURRET = { x: END - 1, z: -1, radius: 3.4 };
const COPPER = { hex: '#5a9184', photo: 'metal' };
const SLAB = { hex: '#a89a86', photo: 'concreteBroken' };
const DARK = '#1d1a17';
const PANE = { hex: '#1c2427', gloss: 0.9 };
const LAMPLIGHT = { hex: '#ffc983', glow: 0.8 };
const WALLPAPER = ['#8ea596', '#c58a62', '#d8c48e', '#8496a6', '#b8717a'];

const bayX = (i) => MIDDLE + BAY * (i + 0.5);
const floorY = (floor) => GROUND + floor * FLOOR;
/** The near corner is torn open from the roof down: bays of the front and of the end wall that are gone. */
const isGoneInFront = (bay, floor) => bay >= BAYS + 1 - floor;
const isGoneAtEnd = (bay, floor) => bay < floor - (floor === FLOORS - 1 ? 1 : 0);

const eachBay = (bays, build) => repeat(FLOORS, (floor) => repeat(bays, (bay) => build(bay, floor)));

/** The windows of the front, in walls that have weathered differently. */
const WINDOWS = {
  lit: { hasBalcony: false, isLit: true, wall: PINK },
  balcony: { hasBalcony: true, wall: PINK },
  fadedBalcony: { hasBalcony: true, wall: FADED },
  plain: { hasBalcony: false, wall: STAINED },
  fadedPlain: { hasBalcony: false, wall: FADED },
};

function walls() {
  const places = Object.fromEntries(Object.keys(WINDOWS).map((name) => [name, []]));
  const kindOf = (bay, floor) => {
    const draw = (bay * 7 + floor * 5) % 11;
    if (draw === 3) return 'lit';
    if (floor === 0 || (bay + floor) % 2) return draw % 3 ? 'balcony' : 'fadedBalcony';
    return draw % 2 ? 'plain' : 'fadedPlain';
  };
  eachBay(BAYS, (bay, floor) => {
    places[kindOf(bay, floor)].push({ x: -bayX(bay), y: floorY(floor) });
    if (!isGoneInFront(bay, floor)) places[kindOf(bay + 3, floor)].push({ x: bayX(bay), y: floorY(floor) });
    return [];
  });
  eachBay(4, (bay, floor) => {
    if (!isGoneAtEnd(bay, floor)) places[kindOf(bay + 1, floor)].push({ x: END, y: floorY(floor), z: -3.5 - BAY * (bay + 0.5), yaw: Math.PI / 2 });
    return [];
  });
  return [
    ...Object.entries(WINDOWS).map(([name, look]) => copiesOf(windowBay(look), places[name])),
    copiesOf(arcadeBay(), repeat(BAYS, (bay) => bothSides((side) => [{ x: side * bayX(bay) }]))),
    ...bothSides((side) => box(0.4, TOP, DEPTH - 3.5, side < 0 ? -END : END - 5.8, TOP / 2, -(DEPTH + 3.5) / 2, STAINED)),
    box(END - 0.2, GROUND, DEPTH - 3.5, END / 2, GROUND / 2, -(DEPTH + 3.5) / 2, STAINED), box(END * 2 - 6, TOP, DEPTH - 5.5, -3, TOP / 2, -(DEPTH + 5.5) / 2, STAINED),
  ];
}

/** What the torn corner shows: the rooms with their wallpaper, some of the furniture, and the floors that hang over the edge. */
function openRooms(random) {
  const rooms = eachBay(BAYS, (bay, floor) => {
    if (!isGoneInFront(bay, floor)) return [];
    const [x, y] = [bayX(bay), floorY(floor)];
    return [
      box(BAY, FLOOR - 0.3, 0.1, x, y + FLOOR / 2, -5.4, { hex: WALLPAPER[(bay + floor * 2) % WALLPAPER.length], photo: 'plasterPeeling' }),
      box(0.14, FLOOR - 0.3, 4.6 - random() * 2, x - BAY / 2, y + FLOOR / 2, -3.4, { hex: WALLPAPER[(bay + floor) % WALLPAPER.length], photo: 'plasterPeeling' }),
      box(0.95, 2.1, 0.06, x + 0.5, y + 1.15, -5.32, '#4a3426'),
      box(1.3, 0.35, 1.9, x - 0.5, y + 0.55, -3.6 + random(), '#d9d0bd'), box(1.36, 0.16, 1.2, x - 0.5, y + 0.76, -3.2 + random(), WALLPAPER[(bay * 2 + floor) % WALLPAPER.length]),
    ];
  });
  const slabs = repeat(FLOORS, (floor) => {
    const [from, y] = [bayX(BAYS - floor) - BAY / 2, floorY(floor)];
    return [box(END - from, 0.3, 13, (END + from) / 2, y - 0.05, -7.6, SLAB), box(3 + random() * 1.5, 0.28, 2.6, from + 3.4, y - 0.75, 0.1, SLAB).rotateX(0.02)];
  });
  const brokenEdge = repeat(34, () => {
    const floor = 1 + Math.floor(random() * 3);
    const along = random();
    const size = [0.5 + random() * 0.9, 0.4 + random() * 0.7, 0.5 + random() * 0.7];
    const atFront = random() < 0.6;
    return paint(fracturedStone(random, size, 9).translate(atFront ? bayX(BAYS - floor) - 1.4 + along * 8 : END - 0.2, floorY(floor) - 0.1, atFront ? -1 : -2 - along * 9), random() < 0.5 ? STAINED : SLAB);
  });
  const rods = repeat(16, (i) => {
    const [x, y] = [bayX(2) + (i % 8) * 1.6, floorY(1 + (i % 3)) - 0.05];
    return pipe([[x, y, -1.4], [x + 0.1, y - 0.1, -0.2], [x + random() - 0.5, y - 0.9 - random(), 0.5]], 0.025, '#4d2f22', { sides: 4, steps: 4 });
  });
  return [...rooms, ...slabs, ...brokenEdge, ...rods, box(1.1, 1.1, 1.8, bayX(3), floorY(3) + 0.1, 0.3, '#d9d0bd').rotateX(0.02)];
}

const dome = (radius) => [
  turned(repeat(9, (i) => [[Math.cos((i / 8) * 1.44) * radius, Math.sin((i / 8) * 1.44) * radius * 1.12]]), 20, COPPER),
  copiesOf(pipe(repeat(7, (i) => [[0, Math.sin((i / 6) * 1.44) * radius * 1.12, Math.cos((i / 6) * 1.44) * radius + 0.02]]), radius * 0.022, TRIM, { sides: 4, steps: 7 }), repeat(10, (i) => ({ yaw: (i / 10) * Math.PI * 2 }))),
  turned([[radius * 0.2, radius * 1.08], [radius * 0.2, radius * 1.42], [radius * 0.27, radius * 1.45], [radius * 0.12, radius * 1.65], [0.05, radius * 1.8], [0.04, radius * 2.3]], 9, TRIM),
];

/** The upper end of a corner tower: an open room under a copper dome. */
const turretHead = () => merge([
  turned([[TURRET.radius + 0.4, 0], [TURRET.radius + 0.4, 0.5], [0, 0.5]], 18, TRIM), turned([[1.7, 0.5], [1.7, 3]], 12, DARK),
  ...repeat(10, (i) => turned([[0.2, 0.5], [0.16, 3]], 6, TRIM).translate(Math.sin((i / 10) * Math.PI * 2) * 3, 0, Math.cos((i / 10) * Math.PI * 2) * 3)),
  turned([[TURRET.radius, 3], [TURRET.radius + 0.4, 3.1], [TURRET.radius + 0.4, 3.5], [TURRET.radius - 0.2, 3.6]], 18, TRIM), ...dome(TURRET.radius - 0.3).map((part) => part.translate(0, 3.5, 0)),
]);

function turrets(random) {
  const { x, z, radius } = TURRET;
  const body = (height, floors) => [
    turned([[radius + 0.25, 0], [radius + 0.25, 0.9], [radius, 1], [radius, height]], 18, PINK),
    ...repeat(floors + 1, (floor) => turned([[radius, floorY(floor) - 0.35], [radius + 0.2, floorY(floor) - 0.25], [radius + 0.2, floorY(floor)], [radius, floorY(floor) + 0.05]], 18, TRIM)),
    ...repeat(floors, (floor) => repeat(5, (i) => [box(1.45, 2.5, 0.12, 0, floorY(floor) + 1.6, radius, TRIM), box(1.1, 2.15, 0.12, 0, floorY(floor) + 1.6, radius + 0.03, PANE)].map((part) => part.rotateY((i - 2) * 0.72)))),
  ];
  const jagged = repeat(16, (i) => {
    const [angle, height] = [(i / 16) * Math.PI * 2, 0.4 + random() * 2.2];
    return box(1.4, height, 0.45, 0, floorY(1) + height / 2 - 0.2, radius - 0.22, i % 3 ? PINK : STAINED).rotateY(angle);
  });
  return [
    ...body(TOP, FLOORS).map((part) => part.translate(-x, 0, z)), turretHead().translate(-x, TOP, z),
    ...[...body(floorY(1), 1), ...jagged].map((part) => part.translate(x, 0, z)),
    turretHead().rotateZ(-1.95).rotateY(0.5).translate(x + 5.5, 1.2, 9),
  ];
}

const archedWindow = (width, height) => {
  const outline = (half, top) => [[-half, 0], [half, 0], ...repeat(9, (i) => [[Math.cos((i / 8) * Math.PI) * half, top - half + Math.sin((i / 8) * Math.PI) * half]])];
  return merge([
    board(outline(width / 2 + 0.25, height + 0.25), 0.1, TRIM), board(outline(width / 2, height), 0.05, PANE).translate(0, 0, 0.04),
    ...[-0.17, 0.17].map((share) => box(0.09, height - 0.5, 0.1, share * width, height / 2 - 0.2, 0.08, TRIM)), ...repeat(4, (i) => box(width, 0.09, 0.1, 0, ((i + 1) * height) / 5, 0.08, TRIM)),
  ]);
};

/** The middle of the front with three tall windows, the clock that has stopped, and the great dome. */
function middle() {
  const front = 1.5;
  const drum = [turned([[5.3, 0], [5.3, 3.4], [5.8, 3.5], [5.8, 4]], 24, PINK), ...repeat(12, (i) => [box(1.3, 1.9, 0.1, 0, 1.9, 5.26, TRIM), box(0.95, 1.55, 0.1, 0, 1.9, 5.3, PANE)].map((part) => part.rotateY((i / 12) * Math.PI * 2)))];
  const clock = [[1.45, TRIM, 0], [1.2, '#efe9da', 0.05]].map(([radius, look, out]) => paint(new THREE.CylinderGeometry(radius, radius, 0.2, 24).rotateX(Math.PI / 2).translate(0, TOP + 1.9, front + 0.3 + out), look));
  return [
    box(MIDDLE * 2, TOP + 0.6, front + 4, 0, (TOP + 0.6) / 2, front / 2 - 2, PINK), box(MIDDLE * 2 + 0.8, 0.7, front + 5, 0, TOP + 0.5, front / 2 - 2, TRIM), box(MIDDLE * 2 + 0.3, 0.45, front + 4.2, 0, GROUND + 0.1, front / 2 - 2, TRIM),
    copiesOf(archedWindow(2.35, 9.6), [-1, 0, 1].map((i) => ({ x: i * 3.35, y: GROUND + 1, z: front + 0.1 }))),
    ...[-1.5, -0.5, 0.5, 1.5].map((i) => turned([[0.42, 0], [0.36, 0.4], [0.3, 11.6], [0.48, 11.9], [0.48, 12.4]], 10, TRIM).translate(i * 3.35, GROUND + 0.4, front + 0.15)),
    board([[-3.6, 0], [3.6, 0], [3.6, 1.2], [1.9, 2.2], [1.6, 3.6], [-1.6, 3.6], [-1.9, 2.2], [-3.6, 1.2]], 0.8, PINK).translate(0, TOP + 0.6, front + 0.3), ...clock,
    box(0.09, 0.85, 0.05, 0, TOP + 2.25, front + 0.5, DARK), box(0.6, 0.09, 0.05, 0.25, TOP + 1.85, front + 0.5, DARK),
    ...drum.map((part) => part.translate(0, TOP + 2, -5)), ...dome(5.4).map((part) => part.translate(0, TOP + 6, -5)),
    ...[-1, 0, 1].map((i) => box(2, 3.3, 0.1, i * 3.2, 2.2, front + 0.04, i ? PANE : { hex: '#ffbf78', glow: 0.25 })),
    box(9.6, 0.18, 3.6, 0, 4.3, front + 1.8, COPPER), box(9.8, 0.4, 0.12, 0, 4.3, front + 3.6, TRIM), ...repeat(9, (i) => box(0.16, 0.16, 0.16, i * 1.1 - 4.4, 4.05, front + 3.62, LAMPLIGHT)),
    ...bothSides((side) => [beam([side * 4.4, 4.4, front + 3.5], [side * 4.4, 7.4, front], 0.07, IRON), turned([[0.22, 0], [0.16, 0.4], [0.13, 4.2]], 8, IRON).translate(side * 4.5, 0, front + 3.4)]),
    ...[0.6, 0.4, 0.2].map((height, i) => box(9 + i * 0.8, height, 1.2 + i * 0.5, 0, height / 2, front + 0.6 + i * 0.25, TRIM)),
    pipe([[0, TOP + 15.5, -5], [0, TOP + 22, -5]], 0.07, IRON, { sides: 5, steps: 1 }),
    board([[0, 0], [3.4, -0.5], [2.6, -1], [3.5, -1.7], [0, -1.9]], 0.02, '#a03028').translate(0.05, TOP + 21.8, -5),
  ];
}

function roof() {
  const rightBays = 2;
  const wing = (from, to) => [box(to - from, 0.55, 1.1, (from + to) / 2, TOP + 0.1, 0.2, TRIM), box(to - from, 0.3, 12.6, (from + to) / 2, TOP + 3.8, -8.4, SLAB), box(to - from, 3.6, 10, (from + to) / 2, TOP + 1.9, -8.6, STAINED)];
  return [
    ...wing(-END + 1, -MIDDLE), ...wing(MIDDLE, MIDDLE + BAY * rightBays),
    copiesOf(roofBay(), [...repeat(BAYS, (bay) => ({ x: -bayX(bay), y: TOP + 0.3 })), ...repeat(rightBays, (bay) => ({ x: bayX(bay), y: TOP + 0.3 }))]),
    ...repeat(5, (i) => beam([MIDDLE + BAY * rightBays - 0.4, TOP + 0.4 + i * 0.8, -2 - i * 1.6], [MIDDLE + BAY * rightBays + 1.2 + (i % 3) * 1.4, TOP + 0.3 + i * 0.6, -2 - i * 1.6], 0.2, '#5b4836')),
    ...repeat(3, (i) => box(1.6, 2.6, 1.1, -8 - i * 5.6, TOP + 5, -9, STAINED)),
  ];
}

/** HOTEL AURELIA in lamps on the roof. The last letters have come down with the corner. */
function name() {
  const style = { weight: 0.17, gap: 0.32, depth: 0.12 };
  const lamps = { hex: '#ff6a3a', glow: 0.55 };
  const [y, z] = [TOP + 4, -1.9];
  const hanging = { 5: [0.55, -1.4, 0.8], 6: [2.5, -7.6, 1.9] };
  const aurelia = lettering('AURELIA', 2.5, lamps, style).map((letter, i) => {
    if (!hanging[i]) return letter.translate(12.6, y + 1.2, z);
    letter.computeBoundingBox();
    const middle = (letter.boundingBox.min.x + letter.boundingBox.max.x) / 2;
    const [roll, drop, out] = hanging[i];
    return letter.translate(-middle, 0, 0).rotateZ(-roll).translate(12.6 + middle, y + 1.2 + drop, z + out);
  });
  return [
    ...lettering('HOTEL', 2.5, lamps, style).map((letter) => letter.translate(-13.2, y + 1.2, z)), ...aurelia,
    ...letterFrame(11, 3.8, IRON).map((part) => part.translate(-13.2, y, z)), ...letterFrame(7.6, 3.8, IRON).map((part) => part.translate(9.6, y, z)),
  ];
}

/** What the years have done to the front: rust and rain that ran down from sills and cornices, and brick where the plaster has gone. */
const weathering = (random) => [
  ...repeat(46, () => {
    const [bay, floor, side] = [Math.floor(random() * BAYS), Math.floor(random() * FLOORS), random() < 0.5 ? -1 : 1];
    if (side > 0 && isGoneInFront(bay, floor)) return [];
    const [wide, long, x] = [0.08 + random() * 0.22, 0.7 + random() * 1.7, side * bayX(bay) + (random() - 0.5) * 1.5];
    return [board([[x - wide, 0], [x + wide, 0], [x + wide * 0.4, -long * 0.7], [x, -long], [x - wide * 0.5, -long * 0.6]], 0.01, { hex: '#7d5d4e', photo: 'plasterPeeling' }).translate(0, floorY(floor) + 0.42, 0.015)];
  }),
  ...repeat(26, () => {
    const [bay, side, y] = [Math.floor(random() * BAYS), random() < 0.5 ? -1 : 1, GROUND + 0.6 + random() * 12];
    const [x, size] = [side * (bayX(bay) + BAY / 2), 0.35 + random() * 0.55];
    if (side > 0 && isGoneInFront(bay, Math.floor((y - GROUND) / FLOOR))) return [];
    return [board(repeat(8, (i) => [[x + Math.cos((i / 8) * Math.PI * 2) * size * (0.45 + random() * 0.5), y + Math.sin((i / 8) * Math.PI * 2) * size * (0.8 + random() * 1.1)]]), 0.01, { hex: '#96654e', photo: 'rubbleBrick' }).translate(0, 0, 0.02)];
  }),
];

const blinds = (random) => bothSides((side) => repeat(BAYS, (bay) => (random() < 0.12 ? [] : [blind(random, random() < 0.55).translate(side * bayX(bay), 0, 0)])));

/** A grand hotel of the old days, 50 m wide, that faces +z. Its corner at +x has come down. */
export function hotel() {
  const random = createRandom(29);
  return ready(merge([...walls(), ...openRooms(random), ...turrets(random), ...middle(), ...roof(), ...name(), ...weathering(random), ...blinds(random)]));
}

/** The dry fountain in front of the hotel, half full of sand. */
export function fountain() {
  const stone = { hex: '#d9cfb9', photo: 'stone' };
  return merge([
    turned([[3.7, 0], [3.7, 0.25], [3.35, 0.3], [3.35, 0.7], [3.5, 0.75], [3.5, 0.9], [3.05, 0.9], [2.95, 0.3]], 20, stone), turned([[3, 0.62], [1.4, 0.74], [0, 0.95]], 14, natural('sand', 0.9)),
    turned([[0.75, 0.5], [0.45, 0.9], [0.3, 1.6], [0.42, 1.9], [1.5, 2.15], [1.65, 2.35], [1.5, 2.35], [0.4, 2.15]], 16, stone),
    turned([[0.26, 2.1], [0.18, 2.6], [0.3, 2.95], [0.7, 3.1], [0.78, 3.22], [0.2, 3.15], [0.12, 3.5], [0.24, 3.75], [0.02, 4.1]], 12, stone),
  ]);
}
