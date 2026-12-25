import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { box, merge, paint } from '../geometry.js';
import { loft, pipe, roundedRing } from '../organic.js';
import { person } from './people.js';
import { floor, houseOutline, inWindow, ledge, mirrored, raise, sheet, wall, windowEdges } from './plating.js';
import { signLetters } from './signLetters.js';

/** Metres: half the length and half the beam of the hull, and the height of each deck above the quay. */
const LENGTH = 45;
const BEAM = 10;
const DECKS = { cars: 0.8, promenade: 6, sun: 8.95, bridge: 11.6 };
const WATER = -1.6;
const RAIL = 1.05;

/** Sound paintwork; the metal photo would add rust. */
const coat = (hex, gloss, glow = 0) => ({ hex, gloss, glow, photo: 'panels' });
const TEAL = coat('#123c44', 0.35);
const RED = coat('#7a2a1e', 0.1);
const YELLOW = coat('#d99a1e', 0.4, 0.02);
const WHITE = coat('#ddd6c6', 0.4, 0.03);
const LIT_WHITE = coat('#dcc9a2', 0.2, 0.11);
const ORANGE = coat('#e8641f', 0.6, 0.015);
const DECK = { hex: '#3d4b46', gloss: 0.2 };
const CAR_FLOOR = { hex: '#565b57', photo: 'concrete', glow: 0.03 };
const DARK = coat('#1d2224', 0.3);
const GLASS = coat('#0d171b', 1);
const LAMP = { hex: '#ffd9a0', glow: 1.3 };
/** The lamps of the car deck leave its lower half in the shade. */
const INSIDE = { low: coat('#6f6248', 0.2, 0.05), middle: coat('#b8955c', 0.2, 0.1), high: coat('#e0b678', 0.2, 0.26) };

/** Half the width of the hull `along` metres from its middle: straight sides that draw in towards both ends. */
const beam = (along) => BEAM * (1 - 0.42 * Math.max(0, (Math.abs(along) - 20) / 25) ** 2.2);

const steps = (from, to, count) => Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);

/** Outline of the hull, drawn in by `inset`, with points at the given places along it. */
const hullOutline = (inset = 0, places = steps(LENGTH, -LENGTH, 44)) =>
  mirrored(places.map((z) => [beam(z) - inset, z * (1 - inset / LENGTH)]));

/** How far from the middle of the ship an upper deck reaches at `x`, if its sides end after `half` metres. */
const deckEnd = (half, side, x) => half + 1.4 * (1 - (x / side) ** 2);

/** Outline of an upper deck that ends in a gentle curve. */
function deckOutline(half, inset = 0) {
  const side = beam(half) - inset;
  const front = steps(side, -side, 10).slice(1, -1).map((x) => [x, -deckEnd(half, side, x)]);
  return mirrored([...steps(half, -half, 36).map((z) => [beam(z) - inset, z]), ...front]);
}

const OPENING = { reach: 33, pitch: 5.2, width: 3.9, low: 2.1, high: 4.5 };
const isOpen = ([, , z]) => Math.abs(z) < OPENING.reach && inWindow(z, OPENING.pitch, OPENING.width);
const OPENING_PLACES = [LENGTH - 7, ...windowEdges(OPENING.reach, OPENING.pitch, OPENING.width), 7 - LENGTH];

/** The bulwark drops to the car deck where the ramps are. */
const bulwark = (z) => DECKS.cars + 1.1 * Math.min(1, Math.max(0, (LENGTH - 2 - Math.abs(z)) / 3));

function hull() {
  const [outside, strake] = [hullOutline(), hullOutline(-0.2)];
  const below = (inset, from, to, look) => sheet(raise(hullOutline(inset[0]), from), raise(hullOutline(inset[1]), to), () => look);
  return [
    below([1.1, 0.5], WATER - 1, WATER + 0.35, RED),
    below([0.5, 0.45], WATER + 0.35, WATER + 0.55, WHITE),
    below([0.45, 0], WATER + 0.55, 0.3, TEAL),
    ledge(outside, strake, 0.3, DARK),
    wall(strake, 0.3, 0.68, DARK),
    ledge(strake, outside, 0.68, DARK),
    wall(outside, 0.68, bulwark, TEAL),
    ledge(outside, hullOutline(0.22), bulwark, WHITE),
    wall([...hullOutline(0.22)].reverse(), DECKS.cars, bulwark, LIT_WHITE),
  ];
}

/** The engine casing between the lanes, with a door and hazard stripes at both ends. */
function engineCasing(top) {
  const end = [
    ...steps(-0.95, 0.95, 5).map((x, i) => box(0.38, 1.1, 0.06, x, 1.5, 13.03, i % 2 ? DARK : coat('#d99a1e', 0.3, 0.12))),
    box(0.8, 1.9, 0.08, 0.45, 3.05, 13.04, coat('#a83822', 0.3, 0.08)), box(0.3, 0.2, 0.12, 0.45, 4.3, 13.05, LAMP),
  ];
  const sides = [[DECKS.cars, 2, TEAL], [2, 4.4, INSIDE.middle], [4.4, top, INSIDE.high]];
  return [
    ...sides.map(([low, high, look]) => box(2.3, high - low, 26, 0, (low + high) / 2, 0, { ...look, glow: look.glow || 0.04 })),
    ...end, ...end.map((part) => part.clone().rotateY(Math.PI)),
  ];
}

/** The open car deck: pierced sides and a lit ceiling with its beams. */
function carDeck() {
  const outline = hullOutline(0.05, OPENING_PLACES);
  const inside = [...hullOutline(0.4, OPENING_PLACES)].reverse();
  const top = DECKS.promenade - 0.3;
  const isRamp = ([x]) => Math.abs(x) < 1;
  const sides = (line, low, middle, high) => [
    sheet(raise(line, 1.8), raise(line, OPENING.low), (centre) => (isRamp(centre) ? null : low)),
    sheet(raise(line, OPENING.low), raise(line, OPENING.high), (centre) => (isRamp(centre) || isOpen(centre) ? null : middle)),
    sheet(raise(line, OPENING.high), raise(line, top), (centre) => (isRamp(centre) ? null : high)),
  ];
  const lamps = steps(31, -31, 12).flatMap((z) => [-6.4, -2.6, 2.6, 6.4].map((x) => box(0.2, 0.1, 1.7, x, top - 0.08, z, LAMP)));
  const beams = steps(33.6, -33.6, 13).map((z) => box(2 * beam(z) - 0.6, 0.34, 0.24, 0, top - 0.2, z, LIT_WHITE));
  const lanes = [-5, 5].flatMap((x) => steps(40, -40, 16).map((z) => box(0.14, 0.02, 2.4, x, DECKS.cars + 0.02, z, { hex: '#d9b23a', gloss: 0.2, glow: 0.05 })));
  return [
    floor(hullOutline(0.05), DECKS.cars, CAR_FLOOR),
    floor(hullOutline(0.05, OPENING_PLACES), top, INSIDE.high, true),
    ...sides(outline, WHITE, WHITE, WHITE),
    ...sides(inside, INSIDE.low, INSIDE.middle, INSIDE.high),
    ...engineCasing(top), ...beams, ...lamps, ...lanes,
  ];
}

/** Upper deck: a slab with a coloured edge, seen from both sides. */
function slab(outline, y, thickness, edge, ceiling) {
  return [floor(outline, y, DECK), wall(outline, y - thickness, y, edge), floor(outline, y - thickness, ceiling, true)];
}

/** Deck house with a band of windows; one in eight is dark. */
function deckHouse(random, plan, from, to, sill, height) {
  const outline = houseOutline({ pitch: 2.4, pane: 1.7, ...plan });
  const isPane = ([x, , z]) => (Math.abs(x) > plan.width - 0.01 && inWindow(z, 2.4, 1.7)) || (Math.abs(z) > plan.length - 0.01 && inWindow(x, 2.4, 1.7));
  const pane = () => (random() < 0.14 ? GLASS : coat('#ffb35e', 1, 0.24 + random() * 0.4));
  return [
    wall(outline, from, from + sill, WHITE),
    sheet(raise(outline, from + sill), raise(outline, from + sill + height), (centre) => (isPane(centre) ? pane() : WHITE)),
    wall(outline, from + sill + height, to, WHITE),
  ];
}

function railing(outline, y) {
  const bars = [0.4, 0.72, RAIL].map((height) => wall(outline, y + height - 0.06, y + height, WHITE));
  return [...bars, ...outline.slice(1).map(([x, z]) => box(0.07, RAIL, 0.07, x, y + RAIL / 2, z, WHITE))];
}

function passengerDecks(random) {
  const [low, high] = [deckOutline(38), deckOutline(37, -0.15)];
  const rim = steps(36, -36, 15).flatMap((z) => [-1, 1].map((side) => ({ z, x: side * (beam(z) - 0.12) })));
  return [
    ...slab(low, DECKS.promenade, 0.3, YELLOW, INSIDE.high),
    wall(low, DECKS.promenade, DECKS.promenade + RAIL, WHITE),
    ledge(low, deckOutline(38, 0.14), DECKS.promenade + RAIL, { hex: '#6b4a2c', photo: 'planks', gloss: 0.4 }),
    ...deckHouse(random, { width: 7.7, length: 33, corner: 1.6 }, DECKS.promenade, DECKS.sun - 0.2, 0.95, 1.15),
    ...slab(high, DECKS.sun, 0.25, WHITE, LIT_WHITE),
    ...rim.map(({ x, z }) => box(0.18, DECKS.sun - DECKS.promenade - 0.2, 0.18, x, (DECKS.sun + DECKS.promenade) / 2 - 0.1, z, WHITE)),
    ...rim.map(({ x, z }) => box(0.3, 0.1, 0.3, x * 0.92, DECKS.sun - 0.3, z + 2.4, LAMP)),
    ...railing(deckOutline(36.7, 0.05), DECKS.sun),
    ...deckHouse(random, { width: 5.8, length: 24, corner: 1.3 }, DECKS.sun, DECKS.bridge - 0.2, 0.85, 1.1),
    ...slab(houseOutline({ width: 6.4, length: 24.6, corner: 1.5 }), DECKS.bridge, 0.2, WHITE, LIT_WHITE),
  ];
}

/** Wheelhouse above the end of the ship that points along -z. */
function wheelhouse() {
  const plan = { width: 4.3, length: 2.4, corner: 0.9, pitch: 1.5, pane: 1.3 };
  const [sill, head] = [DECKS.bridge + 1, DECKS.bridge + 2.25];
  const lower = houseOutline(plan);
  const upper = lower.map(([x, z]) => [x * 1.06, z * 1.1]);
  const roof = houseOutline({ ...plan, width: 5, length: 3.1 });
  const wings = houseOutline({ width: 9, length: 1.3, corner: 0.5 });
  const isPane = ([x, , z]) => (Math.abs(x) > 4.3 && inWindow(z, 1.5, 1.3)) || (Math.abs(z) > 2.4 && inWindow(x, 1.5, 1.3));
  return merge([
    ...slab(wings, DECKS.bridge + 0.02, 0.22, YELLOW, LIT_WHITE),
    wall(wings, DECKS.bridge, DECKS.bridge + 0.95, WHITE),
    wall(lower, DECKS.bridge, sill, WHITE),
    sheet(raise(lower, sill), raise(upper, head), (centre) => (isPane(centre) ? coat('#29443f', 1, 0.07) : WHITE)),
    ...slab(roof, head + 0.24, 0.24, TEAL, LIT_WHITE),
    box(6, DECKS.bridge - DECKS.sun - 0.2, 3.6, 0, (DECKS.bridge + DECKS.sun) / 2 - 0.1, 0.4, WHITE),
    ...[-8.6, 8.6].flatMap((x) => [box(0.16, 2.6, 0.16, x, DECKS.bridge - 1.35, 0, WHITE), bulb(0.17, x, DECKS.bridge + 1.1, -1.1, { hex: x < 0 ? '#ff3a20' : '#2bff7a', glow: 1.4 })]),
    pipe([[0, head, 0.6], [0, head + 1.7, 0.6]], 0.09, WHITE, { sides: 6, steps: 1 }),
    box(2.7, 0.2, 0.24, 0, head + 1.75, 0.6, WHITE),
    paint(new THREE.SphereGeometry(0.5, 12, 8).translate(2.4, head + 0.75, 0.7), WHITE),
    paint(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 12).rotateX(Math.PI / 2).translate(-2.2, head + 0.7, -1.2), DARK),
    paint(new THREE.CircleGeometry(0.24, 12).rotateY(Math.PI).translate(-2.2, head + 0.7, -1.47), { hex: '#fff2d8', glow: 1.6 }),
  ]).translate(0, 0, -28.5);
}

function funnel() {
  const ring = ([y, across, along]) => Array.from({ length: 24 }, (_, i) => {
    const angle = (i / 24) * Math.PI * 2;
    return [Math.cos(angle) * across, y, Math.sin(angle) * along];
  });
  const outline = [[11.5, 2, 3.7], [13, 1.9, 3.5], [16.2, 1.75, 3.25], [16.3, 1.75, 3.24], [17.3, 1.7, 3.15], [17.4, 1.7, 3.14], [18.6, 1.66, 3.05], [19.4, 1.7, 3.1], [19.5, 1.5, 2.9]];
  const paintAt = ([, y]) => (y > 17.35 ? DARK : y > 16.25 ? WHITE : YELLOW);
  return [
    loft(outline.map(ring), paintAt),
    ...[-1.5, 0, 1.5].map((z) => paint(new THREE.CylinderGeometry(0.34, 0.34, 1.1, 10).translate(0, 19.8, z), DARK)),
    ...[-1, 1].flatMap((side) => steps(12.4, 13.6, 4).map((y) => box(0.1, 0.14, 2.6, side * 1.93, y, 0, DARK))),
    ...[8.5, 14.5, -8.5, -14.5].flatMap((z) => [box(1.5, 1, 1.9, 2.6, 12.1, z, WHITE), box(1.1, 0.7, 1.1, -2.8, 11.95, z + 1.4, WHITE)]),
  ];
}

const MAST = { along: 17.5, top: 22.6 };

const bulb = (radius, x, y, z, look) => paint(new THREE.SphereGeometry(radius, 8, 6).translate(x, y, z), look);

/** Bulbs strung on a sagging line. */
function lightChain(from, to, sag, count) {
  return steps(0, 1, count).map((t) => {
    const [x, y, z] = from.map((value, axis) => value + (to[axis] - value) * t);
    return bulb(0.1, x, y - sag * 4 * t * (1 - t), z, LAMP);
  });
}

function rigging() {
  const line = { hex: '#24292a' };
  return [
    ...[-1, 1].flatMap((end) => {
      const z = end * MAST.along;
      return [
        pipe([[0, DECKS.bridge, z], [0, MAST.top, z]], 0.15, WHITE, { sides: 8, steps: 1 }),
        pipe([[-1.9, 19.6, z], [1.9, 19.6, z]], 0.06, WHITE, { sides: 5, steps: 1 }),
        ...[-1, 1].map((side) => pipe([[side * 4.6, DECKS.bridge, z + 1.6], [0, 20.6, z]], 0.03, line, { sides: 4, steps: 1 })),
        bulb(0.2, 0, MAST.top + 0.2, z, { hex: '#fff4de', glow: 2 }),
        bulb(0.14, 1.8, 19.8, z, { hex: '#ff4326', glow: 1.4 }),
        ...lightChain([0, MAST.top, z], [0, 14.4, end * 30.8], 1.1, 12),
      ];
    }),
    ...lightChain([0, MAST.top, MAST.along], [0, MAST.top, -MAST.along], 1.7, 26),
  ];
}

/** Enclosed lifeboat hanging from its davits on the right side, outboard of the rail. */
function lifeboat(z) {
  const rows = [[-3.4, 0.12, 0.7, 1.5, 2], [-3, 0.7, 0.2, 1.9, 2.4], [-1.7, 1.12, -0.1, 2.25, 2.8], [0, 1.2, -0.15, 2.4, 3], [1.7, 1.12, -0.1, 2.25, 2.8], [3, 0.7, 0.2, 1.9, 2.4], [3.4, 0.12, 0.7, 1.5, 2]];
  const boat = loft(rows.map((row) => roundedRing(...row, 16)), ([, y]) => (y > 1 ? ORANGE : WHITE));
  const davit = (along) => pipe([[5.9, DECKS.sun, along], [6.4, 11.4, along], [7.3, 12.7, along], [8.8, 12.9, along]], 0.12, WHITE, { sides: 6, steps: 10 });
  return [boat.translate(8.8, 9.7, z), davit(z - 2.3), davit(z + 2.3), ...[-2.3, 2.3].map((along) => box(0.06, 1.1, 0.06, 8.8, 12.3, z + along, DARK))];
}

const canister = (x, y, z) => paint(new THREE.CylinderGeometry(0.34, 0.34, 1.3, 12).rotateX(Math.PI / 2).translate(x, y, z), WHITE);

function safetyGear() {
  const right = merge([lifeboat(-9), lifeboat(9)].flat().concat([-19.5, -17.9, 17.9, 19.5].map((z) => canister(8.6, DECKS.sun + 0.6, z))));
  return [right, right.clone().rotateY(Math.PI)];
}

/** Ramp flap, winches, bollards and lamps at the end that points along -z; lowered onto the pier or raised for sea. */
function mooringEnd(isLowered) {
  const flap = isLowered
    ? box(9.4, 0.24, 5, 0, 0, -2.5, CAR_FLOOR).rotateX(-0.13).translate(0, DECKS.cars - 0.12, -LENGTH)
    : box(9.4, 4.6, 0.24, 0, DECKS.cars + 2.3, -LENGTH, TEAL);
  const gear = [-1, 1].flatMap((side) => [
    paint(new THREE.CylinderGeometry(0.5, 0.5, 1.2, 14).rotateZ(Math.PI / 2).translate(side * 5.6, 1.5, -39.8), DARK),
    ...[-0.35, 0.35].map((z) => paint(new THREE.CylinderGeometry(0.17, 0.2, 0.7, 10).translate(side * 5.7, 1.15, z - 42), DARK)),
    ...steps(0, 4, 4).map((i) => box(0.3, 0.12, 0.95, side * 4.85, DECKS.cars + 0.06, -39.4 - i * 1.15, i % 2 ? DARK : { ...YELLOW, glow: 0.05 })),
  ]);
  const floodlights = [-6, -2.2, 2.2, 6].flatMap((x) => [box(0.6, 0.36, 0.3, x, 5.42, -38.9, DARK), box(0.5, 0.26, 0.06, x, 5.4, -39.08, { hex: '#fff0d0', glow: 1.8 })]);
  return merge([flap, ...gear, ...floodlights]);
}

function nameplates() {
  const ink = coat('#0a1c21', 0.2);
  const board = signLetters('MARINER', 0.92, ink, 0.05);
  const side = signLetters('MARINER', 1, ink, 0.06);
  return [0, Math.PI].flatMap((turn) => [
    board.clone().translate(0, DECKS.promenade + 0.5, 39.46).rotateY(turn),
    ...[-12.6, 12.6].map((z) => side.clone().rotateY(Math.PI / 2).translate(BEAM + 0.03, 5.08, z).rotateY(turn)),
  ]);
}

/** People who made it, looking back at the road. A few of them wave. */
function passengers(random) {
  const atRail = (x, y, z, yaw, legs) =>
    person(random, { right: random() < 0.3 ? 'waving' : 'leaning', left: random() < 0.7 ? 'leaning' : 'resting', legs }).rotateY(yaw).translate(x, y, z);
  const front = [-5.6, -4.3, -3.5, -1.2, 0.4, 1.5, 3.9, 5.2].map((x) => atRail(x, DECKS.promenade, deckEnd(38, 8.2, x) - 0.5, 0.3 - random() * 0.2, false));
  const side = [33, 31.6, 27, 22.4, 21.5, 16.8, 11, 9.9, 3, -4, -5.2].map((z) => atRail(beam(z) - 0.8, DECKS.promenade, z, 0.9 + random() * 0.6, false));
  const above = [[-3.4, 36.6], [-0.6, 37.2], [0.3, 37.1], [4.4, 36.2], [7.4, 33], [8, 30.2]].map(([x, z]) => atRail(x, DECKS.sun, z, 0.3 + random() * 0.5, true));
  return [...front, ...side, ...above];
}

/** Double-ended car ferry, 90 m long, lying along z with its ramp lowered at the +z end. The origin is at quay height. */
export function ferry() {
  const random = createRandom(61);
  const bridge = wheelhouse();
  return merge([
    ...hull(), ...carDeck(), ...passengerDecks(random), ...funnel(), ...rigging(), ...safetyGear(), ...nameplates(), ...passengers(random),
    bridge, bridge.clone().rotateY(Math.PI),
    mooringEnd(false), mooringEnd(true).rotateY(Math.PI),
  ]);
}
