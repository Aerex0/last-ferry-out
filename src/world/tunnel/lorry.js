import * as THREE from 'three';
import { createRandom, lerp, smoothstep, valueNoise } from '../../core/math.js';
import { box, cover, merge, paint } from '../geometry.js';
import { fracturedStone, loft, pipe, roundedRing } from '../organic.js';

/** The box: half its length and width, and the heights of its floor and roof. */
const BOX = { half: 6.1, side: 1.22, floor: 1.28, roof: 3.86 };
const SHEET = 0.036;
const RIDGE = 0.07;
const PAINT = new THREE.Color('#2f6c84');
const BLISTERED = new THREE.Color('#2b211b');
const ASH = new THREE.Color('#77695b');
const BARE = new THREE.Color('#7d4425');
const FRAME = { hex: '#23211f', photo: 'rust' };
const STEEL = { hex: '#4a4744', photo: 'rust' };
const RUBBER = { hex: '#191919', photo: 'concrete' };
const EMBER = { hex: '#ff5a16', photo: 'rubble', glow: 0.5 };
const SMOULDERING = { hex: '#a5340e', photo: 'rubble', glow: 0.1 };
const CHARRED = { hex: '#1d1712', photo: 'planks' };
const CAB = { hex: '#a5381f', gloss: 0.35 };
const GLASS = { hex: '#0c1012', gloss: 0.9 };

const mixed = new THREE.Color();

/** Height above which the fire has eaten the right side away, for a place so far behind the middle of the box. */
const burntFrom = (z) => 2.05 + ((z - 1.1) / 1.75) ** 2 * 1.1 + valueNoise(z * 2.6, 3) * 0.22 + valueNoise(z * 9, 5) * 0.1;

/** Paint that blisters, turns to ash and falls off the closer the fire is. `burnt` is 0 for cold steel and 1 at the edge of a hole. */
function scorched(burnt, z, y) {
  const patches = valueNoise(z * 1.9 + y * 0.8, 11) * 0.5 + 0.5;
  if (burnt > 0.97 && patches > 0.45) return SMOULDERING;
  mixed.copy(PAINT).lerp(BLISTERED, smoothstep(0.12, 0.5, burnt + patches * 0.12));
  mixed.lerp(patches > 0.5 ? ASH : BARE, smoothstep(0.55, 0.85, burnt) * 0.8);
  return { hex: mixed.clone(), photo: burnt > 0.35 ? 'rust' : 'metal' };
}

/**
 * A corrugated wall of `length` metres in the plane z = 0 that looks towards +z. `topAt(along)` tells where it ends, `lookAt(along, y)`
 * what covers it. The ridges run upwards.
 */
function corrugated(length, [low, high], topAt, lookAt) {
  const columns = Math.round(length / RIDGE);
  const position = [];
  const looks = [];
  const depth = (i) => (i % 4 < 2 ? 0 : -SHEET);
  for (let i = 0; i < columns; i++) {
    const [a, b] = [i * RIDGE - length / 2, (i + 1) * RIDGE - length / 2];
    const [topA, topB] = [Math.min(high, topAt(a)), Math.min(high, topAt(b))];
    const rows = Math.ceil((Math.max(topA, topB) - low) / 0.36);
    for (let row = 0; row < rows; row++) {
      const [from, to] = [row / rows, (row + 1) / rows];
      const [a0, a1, b0, b1] = [lerp(low, topA, from), lerp(low, topA, to), lerp(low, topB, from), lerp(low, topB, to)];
      position.push(a, a0, depth(i), b, b0, depth(i + 1), b, b1, depth(i + 1), a, a0, depth(i), b, b1, depth(i + 1), a, a1, depth(i));
      looks.push(lookAt((a + b) / 2, (a0 + b1) / 2));
    }
  }
  const sheet = new THREE.BufferGeometry();
  sheet.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  sheet.computeVertexNormals();
  const painted = paint(sheet, '#ffffff');
  looks.forEach((look, i) => cover(painted.attributes, i * 6, i * 6 + 6, look));
  return painted;
}

const whole = () => Infinity;

function walls() {
  const { half, side, floor, roof } = BOX;
  const nearFire = (z, y) => smoothstep(1.5, 0, burntFrom(z) - y);
  const right = corrugated(half * 2, [floor, roof], (along) => burntFrom(-along), (along, y) => scorched(nearFire(-along, y), along, y));
  const left = corrugated(half * 2, [floor, roof], whole, (along, y) => scorched(smoothstep(2.6, 3.9, y) * 0.8, along, y));
  const front = corrugated(side * 2, [floor, roof], whole, (along, y) => scorched(smoothstep(1.6, 3.4, y) * 0.9, along, y));
  return [
    right.rotateY(Math.PI / 2).translate(side, 0, 0),
    left.rotateY(-Math.PI / 2).translate(-side, 0, 0),
    front.rotateY(Math.PI).translate(0, 0, -half),
  ];
}

/** Two doors with their bolts: one folded back along the side, one that swings into the lay-by. */
function doors() {
  const { half, side, floor, roof } = BOX;
  const leaf = () => {
    const bolts = [-0.32, 0.32].flatMap((x) => [
      paint(new THREE.CylinderGeometry(0.022, 0.022, roof - floor - 0.1, 6).translate(x, (floor + roof) / 2, 0.05), STEEL),
      box(0.1, 0.05, 0.05, x, floor + 0.95, 0.06, STEEL), box(0.34, 0.04, 0.03, x + 0.14, floor + 1.05, 0.07, STEEL),
    ]);
    const sheet = corrugated(1.12, [floor + 0.06, roof - 0.06], whole, (along, y) => scorched(smoothstep(1.7, 3.6, y) * 0.95, along * 3, y));
    const back = corrugated(1.12, [floor + 0.06, roof - 0.06], whole, () => ({ hex: '#2a1c14', photo: 'rust', glow: 0.02 })).rotateY(Math.PI).translate(0, 0, -0.02);
    return merge([sheet, back, box(1.16, 0.08, 0.05, 0, floor + 0.06, 0, FRAME), box(1.16, 0.08, 0.05, 0, roof - 0.06, 0, FRAME), ...bolts]);
  };
  const folded = leaf().translate(-0.58, 0, 0).rotateY(Math.PI / 2).rotateY(0.08).translate(side + 0.06, 0, half - 1.2);
  const swinging = leaf().translate(0.58, 0, 0).rotateY(2.05).rotateZ(0.05).translate(-side, 0, half);
  return [folded, swinging];
}

/** The inside of the box, which glows from below, and what burns in it. */
function inside(random) {
  const { half, side, floor, roof } = BOX;
  const lit = (x0, x1, y0, y1, z0, z1, look) => {
    const quad = new THREE.BufferGeometry();
    const [a, b, c, d] = x0 === x1 ? [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]] : y0 === y1 ? [[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]] : [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]];
    quad.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, a, c, d].flat(), 3));
    quad.computeVertexNormals();
    return paint(quad, look);
  };
  const steps = 6;
  const left = Array.from({ length: steps }, (_, i) => {
    const [y0, y1] = [lerp(floor, roof, i / steps), lerp(floor, roof, (i + 1) / steps)];
    return lit(-side + 0.05, -side + 0.05, y0, y1, half, -half, { hex: '#ff6a22', photo: 'corrugated', glow: 0.34 * (1 - i / steps) ** 1.4 + 0.03 });
  });
  const cargo = Array.from({ length: 13 }, (_, i) => {
    const size = [0.7 + random() * 0.4, 0.5 + random() * 0.9, 0.7 + random() * 0.4];
    const z = half - 0.9 - Math.floor(i / 2) * 1.35;
    const x = (i % 2 ? 0.5 : -0.5) + (random() - 0.5) * 0.2;
    const look = random() < 0.4 ? EMBER : CHARRED;
    return paint(new THREE.BoxGeometry(...size).rotateY(random() * 0.5).rotateZ((random() - 0.5) * 0.3).translate(x, floor + size[1] / 2, z), look);
  });
  const coals = Array.from({ length: 26 }, () => paint(fracturedStone(random, [0.4, 0.24, 0.4], 7).translate((random() - 0.5) * 2.1, floor + 0.12, (random() - 0.5) * 11.4), random() < 0.6 ? EMBER : CHARRED));
  return [
    ...left, ...cargo, ...coals,
    lit(-side, side, floor, floor, -half, half, { hex: '#7a2b10', photo: 'rubble', glow: 0.12 }),
    lit(-side, side, floor, roof, -half + 0.05, -half + 0.05, { hex: '#ff6a22', photo: 'corrugated', glow: 0.14 }),
  ];
}

/** Rails and posts of the box, bows of its roof that sag where it has burnt through, and what is left of the roof. */
function skeleton() {
  const { half, side, floor, roof } = BOX;
  const long = [-side, side].flatMap((x) => [box(0.12, 0.14, half * 2, x, floor, 0, FRAME), box(0.1, 0.1, half * 2, x, roof, 0, FRAME)]);
  const posts = [-side, side].flatMap((x) => [-half, half].map((z) => box(0.15, roof - floor, 0.15, x, (floor + roof) / 2, z, FRAME)));
  const across = [-half, half].flatMap((z) => [box(side * 2, 0.14, 0.12, 0, floor, z, FRAME), box(side * 2, 0.12, 0.12, 0, roof, z, FRAME)]);
  const bows = Array.from({ length: 11 }, (_, i) => {
    const z = -half + 1 + i * 1.02;
    const sag = Math.max(0, 0.75 - ((z - 1.1) / 3.4) ** 2) * 0.8;
    return pipe([[-side, roof, z], [-side * 0.4, roof - sag, z + 0.05], [side * 0.4, roof - sag * 1.1, z], [side, roof, z]], 0.035, FRAME, { sides: 5, steps: 8 });
  });
  const sheets = [[-half, -3.4], [4.7, half]].map(([from, to]) => box(side * 2, 0.03, to - from, 0, roof + 0.03, (from + to) / 2, { hex: '#4b3a30', photo: 'rust' }));
  return [...long, ...posts, ...across, ...bows, ...sheets];
}

const TYRE = [[0.55, -0.15], [0.94, -0.17], [1, -0.1], [1, 0.1], [0.94, 0.17], [0.55, 0.15]];
const RIM = [[0.57, 0.15], [0.52, 0.02], [0.3, -0.03], [0.22, 0.1], [0.01, 0.12]];

/** Wheels on both ends of an axle; a wheel that has burnt is a bare rim. */
function axle(z, { track = 1.02, radius = 0.5, isBurnt = false }) {
  const turn = (profile, look) => paint(new THREE.LatheGeometry(profile.map(([r, along]) => new THREE.Vector2(r * radius, along)), 18).rotateZ(-Math.PI / 2), look);
  const wheel = () => merge([...(isBurnt ? [] : [turn(TYRE, RUBBER), turn(TYRE, RUBBER).translate(-0.36, 0, 0)]), turn(RIM, { hex: '#54504b', photo: 'rust' }), turn([[0.57, -0.15], [0.57, 0.15]], STEEL)]);
  return [
    wheel().translate(track, radius, z), wheel().rotateY(Math.PI).translate(-track, radius, z),
    box(track * 2, 0.14, 0.14, 0, radius, z, STEEL),
  ];
}

function chassis() {
  const rails = [-0.44, 0.44].map((x) => box(0.12, 0.34, 11.6, x, 1.04, 0.2, FRAME));
  const bearers = Array.from({ length: 9 }, (_, i) => box(2.3, 0.1, 0.08, 0, 1.18, -5.4 + i * 1.4, FRAME));
  const bumper = [box(2.4, 0.16, 0.08, 0, 0.58, 6.05, '#a9a69c'), ...[-0.96, -0.48, 0, 0.48, 0.96].map((x) => box(0.24, 0.15, 0.02, x, 0.58, 6.1, '#a82a18')), box(0.1, 0.55, 0.1, -0.7, 0.8, 5.98, FRAME), box(0.1, 0.55, 0.1, 0.7, 0.8, 5.98, FRAME)];
  const lamps = [-0.92, 0.92].flatMap((x) => [box(0.46, 0.17, 0.08, x, 0.86, 6.04, '#1a1a1a'), box(0.2, 0.12, 0.02, x + 0.1, 0.86, 6.09, '#ff2412', 0.8), box(0.14, 0.12, 0.02, x - 0.12, 0.86, 6.09, '#ff9a20', 0.7)]);
  const guards = [-1.18, 1.18].flatMap((x) => [0.62, 0.92].map((y) => pipe([[x, y, 0.6], [x + Math.sign(x) * 0.04, y - 0.05, -1.4], [x, y, -3.2]], 0.045, STEEL, { sides: 5, steps: 6 })));
  const legs = [-0.7, 0.7].flatMap((x) => [box(0.14, 0.95, 0.14, x, 0.6, -3.9, STEEL), box(0.32, 0.05, 0.32, x, 0.13, -3.9, STEEL)]);
  return [...rails, ...bearers, ...bumper, ...lamps, ...guards, ...legs, ...axle(2.6, {}), ...axle(3.95, {}), ...axle(5.3, { isBurnt: true, radius: 0.46 })];
}

/** The tractor, whose cab has hit the wall and is burning at the back. */
function tractor() {
  const rings = [[-9.35, 1.12, 1.35, 2.5, 5], [-9.3, 1.2, 0.72, 3, 6], [-9.05, 1.23, 0.62, 3.2, 8], [-8.2, 1.24, 0.6, 3.34, 9], [-7.4, 1.24, 0.95, 3.36, 9], [-7.1, 1.2, 1, 3.3, 7]]
    .map(([z, halfWidth, low, high, square]) => roundedRing(z, halfWidth, low, high, square, 28).map(([x, y, along]) => [x, y, along + (along < -9 ? 0.22 * valueNoise(x * 1.7 + y, 7) : 0)]));
  const look = ([x, y, z]) => {
    const isSide = Math.abs(x) > 1.1;
    if (isSide && y > 1.95 && y < 2.75 && z > -9 && z < -8.1) return GLASS;
    if (!isSide && z < -9 && y > 1.8 && y < 2.8) return GLASS;
    if (y < 1) return { hex: '#1c1d1e', photo: 'metal' };
    return z > -7.9 || y > 3.1 ? { hex: '#3a2219', photo: 'rust' } : CAB;
  };
  const cab = loft(rings, look);
  const beside = (side) => [
    box(0.05, 1.5, 0.04, side * 1.245, 1.9, -8.05, '#14100e'), box(0.05, 0.05, 0.92, side * 1.25, 1.75, -8.52, '#d4cfc0'), box(0.08, 0.05, 0.2, side * 1.27, 1.62, -8.2, '#1c1d1e'),
    box(0.1, 0.62, 0.26, side * 1.48, 2.45, -9.1, '#16181a'), box(0.3, 0.04, 0.04, side * 1.36, 2.76, -9.1, '#16181a'),
    box(0.34, 0.08, 0.6, side * 1.1, 0.72, -8.2, STEEL), box(0.34, 0.08, 0.6, side * 1.1, 1.05, -8.2, STEEL),
  ];
  const tank = paint(new THREE.CylinderGeometry(0.34, 0.34, 1.3, 16).rotateX(Math.PI / 2).translate(0.98, 0.72, -6.3), { hex: '#8d8f8c', gloss: 0.3 });
  const hoses = ['#7a1f16', '#23395c', '#1b1b1b'].map((hex, i) => pipe([[-0.3 + i * 0.3, 2.2, -7.1], [-0.25 + i * 0.3, 1.5, -6.8], [-0.2 + i * 0.25, 1.75, -6.5], [-0.1 + i * 0.2, 1.5, -6.15]], 0.025, hex, { sides: 5, steps: 10 }));
  return [
    cab, tank, ...beside(-1), ...beside(1), ...hoses,
    box(1.1, 0.26, 4.6, 0, 0.88, -7, FRAME), paint(new THREE.CylinderGeometry(0.09, 0.09, 1.9, 10).translate(-1, 2.4, -6.85), { hex: '#8d8f8c', gloss: 0.4 }),
    ...axle(-8.6, { track: 1.08 }), ...axle(-5.6, {}),
  ];
}

/** A lorry that hit the end of a lay-by and burns: its nose at -z, its open doors at +z, its worst side at +x. */
export function lorry() {
  const random = createRandom(97);
  return merge([...walls(), ...doors(), ...inside(random), ...skeleton(), ...chassis(), ...tractor()]);
}
