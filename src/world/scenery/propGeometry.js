import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { box, merge, paint } from '../geometry.js';
import { dent, fracturedStone, loft, pipe, roundedRing } from '../organic.js';

const DARK = '#15181b';
const STEEL = '#5b6166';

/** Extrudes a side outline of [z, y] points across `width`, centred on x. */
const outline = (points, width, hex, x = 0) => {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(-z, y)));
  const solid = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  return paint(solid.translate(0, 0, -width / 2).rotateY(Math.PI / 2).translate(x, 0, 0), hex);
};

const rod = (from, to, thickness, hex, glow) => {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const beam = new THREE.BoxGeometry(thickness, thickness, a.distanceTo(b)).lookAt(b.clone().sub(a));
  return paint(beam.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), hex, glow);
};

const wheel = (x, z, radius = 0.34) => {
  const side = Math.sign(x);
  return [
    paint(new THREE.TorusGeometry(radius * 0.76, radius * 0.27, 5, 11).rotateY(Math.PI / 2).translate(x, radius, z), '#0d0e0f'),
    paint(new THREE.CylinderGeometry(radius * 0.6, radius * 0.6, 0.14, 10).rotateZ(Math.PI / 2).translate(x + side * 0.02, radius, z), '#72777b'),
    paint(new THREE.CylinderGeometry(radius * 1.2, radius * 1.2, 0.05, 12).rotateZ(Math.PI / 2).translate(x - side * 0.02, radius * 1.05, z), '#050505'),
  ];
};

const wheels = (x, front, back, radius) =>
  [[-x, front], [x, front], [-x, back], [x, back]].flatMap(([wx, wz]) => wheel(wx, wz, radius));

/** Body rows are [z, half width, underside, top, squareness] from nose to tail. */
const SEDAN_BODY = [
  [-2.3, 0.62, 0.42, 0.66, 3], [-2.2, 0.8, 0.32, 0.76, 3.4], [-1.95, 0.87, 0.26, 0.84, 3.6], [-1.4, 0.91, 0.24, 0.92, 3.8], [-0.8, 0.92, 0.24, 0.98, 3.8],
  [0.4, 0.93, 0.24, 1, 4], [1.3, 0.92, 0.25, 1.02, 3.8], [1.9, 0.88, 0.3, 1, 3.6], [2.2, 0.8, 0.38, 0.95, 3.4], [2.3, 0.66, 0.5, 0.86, 3],
];
const SEDAN_CABIN = [
  [-1.02, 0.7, 0.8, 0.98, 3], [-0.62, 0.76, 0.8, 1.2, 3], [-0.2, 0.75, 0.8, 1.4, 3], [0.35, 0.74, 0.8, 1.46, 3], [0.9, 0.73, 0.8, 1.42, 3], [1.35, 0.73, 0.8, 1.26, 3], [1.8, 0.7, 0.8, 1.02, 3],
];
const VAN_BODY = [
  [-2.6, 0.78, 0.42, 0.95, 4], [-2.45, 0.92, 0.34, 1.12, 4.5], [-1.95, 0.97, 0.3, 1.32, 5], [-1.6, 0.98, 0.3, 1.75, 5], [-1.15, 0.98, 0.3, 2.12, 5], [0.6, 0.99, 0.3, 2.22, 6], [2.3, 0.98, 0.32, 2.2, 6], [2.55, 0.93, 0.38, 2.12, 5], [2.62, 0.84, 0.5, 2, 5],
];
const BUS_BODY = [
  [-5.8, 1, 0.5, 2.7, 5], [-5.65, 1.18, 0.4, 2.95, 6], [-5.2, 1.25, 0.36, 3.05, 7],
  ...Array.from({ length: 13 }, (_, i) => [-4.6 + i * 0.77, 1.25, 0.36, 3.08, 7]),
  [5.3, 1.22, 0.38, 3.02, 6], [5.6, 1.05, 0.5, 2.8, 5],
];
const BOAT_HULL = [
  [-4.8, 0.08, 1.5, 1.75, 2], [-4.2, 0.55, 0.9, 1.72, 2.2], [-3, 1.05, 0.35, 1.6, 2.4], [-1, 1.32, 0.05, 1.45, 2.6], [1.5, 1.34, 0, 1.4, 2.8], [3.4, 1.2, 0.12, 1.42, 3], [3.9, 1.05, 0.3, 1.45, 3],
];

const shell = (rows, sides, colourAt) => loft(rows.map((row) => roundedRing(...row, sides)), colourAt);
const lampShell = (x, y, z, hex, glow = 0) => paint(new THREE.SphereGeometry(0.17, 8, 5).scale(1.25, 0.5, 0.4).translate(x, y, z), hex, glow);

export function sedan(doorsOpen = false) {
  const glass = doorsOpen ? '#07080a' : '#10161b';
  const body = shell(SEDAN_BODY, 16, ([, y]) => (y < 0.34 ? '#1a1c1e' : '#ffffff'));
  const isPillar = (z) => Math.abs(z - 0.42) < 0.06 || z > 1.6;
  const cabin = shell(SEDAN_CABIN, 14, ([, y, z]) => ((y > 1.34 && z > -0.25 && z < 1.2) || isPillar(z) ? '#ffffff' : glass));
  const tail = doorsOpen ? 0.6 : 0;
  const parts = [
    dent(body, 0.022, doorsOpen ? 3 : 1),
    dent(cabin, 0.015, doorsOpen ? 5 : 2),
    lampShell(-0.6, 0.66, -2.2, '#d5dcde'), lampShell(0.6, 0.66, -2.2, '#d5dcde'),
    lampShell(-0.64, 0.8, 2.22, '#7a120c', tail), lampShell(0.64, 0.8, 2.22, '#7a120c', tail),
    paint(new THREE.CapsuleGeometry(0.07, 0.9, 2, 6).rotateZ(Math.PI / 2).translate(0, 0.48, -2.27), '#141618'),
    ...wheels(0.86, -1.42, 1.42),
  ];
  for (const side of [-1, 1]) parts.push(paint(new THREE.SphereGeometry(0.12, 6, 5).scale(0.9, 0.7, 0.6).translate(side, 1.02, -0.62), '#ffffff'));
  if (!doorsOpen) return merge(parts);
  for (const side of [-1, 1]) {
    const panel = loft([[0, 0.05, 0.3, 0.98, 3], [0.5, 0.06, 0.28, 1, 3], [1.08, 0.05, 0.34, 1, 3]].map((row) => roundedRing(...row, 8)), () => '#ffffff');
    const window = loft([[0.12, 0.02, 0.96, 1.05, 2], [0.45, 0.02, 0.96, 1.34, 2], [1.02, 0.02, 0.96, 1.38, 2]].map((row) => roundedRing(...row, 6)), () => '#27323a');
    for (const piece of [panel, window]) parts.push(piece.rotateY(side * 1.05).translate(side * 0.92, 0, -0.75));
  }
  return merge(parts);
}

export function van() {
  const livery = ([x, y, z]) => {
    const cab = z < -0.55 && y > 1.38 && y < 1.98;
    if (cab && (z > -1.7 || Math.abs(x) < 0.86)) return '#10171c';
    if (y < 0.42) return '#1a1c1e';
    return y > 0.95 && y < 1.2 && z > -0.3 ? '#a8472f' : '#ffffff';
  };
  return merge([
    dent(shell(VAN_BODY, 18, livery), 0.025, 4),
    lampShell(-0.66, 0.86, -2.55, '#d5dcde'), lampShell(0.66, 0.86, -2.55, '#d5dcde'),
    ...wheels(0.92, -1.7, 1.7, 0.38),
  ]);
}

export function bus() {
  const livery = ([x, y, z]) => {
    if (z < -5.4 && y > 1.2 && y < 2.55) return '#0f161b';
    if (Math.abs(x) > 1.1 && y > 1.45 && y < 2.5 && z < 5) return Math.floor((z + 5) / 0.77) % 5 === 4 ? '#ffffff' : '#10171c';
    if (y < 0.6) return '#1c1e20';
    return y < 1 ? '#2c3a44' : '#ffffff';
  };
  return merge([
    dent(shell(BUS_BODY, 20, livery), 0.035, 7),
    lampShell(-0.8, 0.95, -5.72, '#d5dcde'), lampShell(0.8, 0.95, -5.72, '#d5dcde'),
    box(1.6, 0.24, 0.1, 0, 2.72, -5.72, '#ffb340', 0.5),
    paint(new THREE.CapsuleGeometry(0.45, 2.2, 3, 8).rotateX(Math.PI / 2).scale(1.6, 0.6, 1).translate(0, 3.1, 2), '#c8c8c4'),
    ...wheels(1.16, -3.7, 3.4, 0.5),
  ]);
}

export function helicopter() {
  const hull = paint(new THREE.SphereGeometry(1, 12, 8).scale(1.15, 1.25, 2.5).translate(0, 1.4, 0), '#a93a22');
  const nose = paint(new THREE.SphereGeometry(0.96, 10, 7).scale(1.05, 1.1, 1.3).translate(0, 1.5, -1.45), '#141c22');
  const blade = (yaw, length, droop) =>
    paint(new THREE.BoxGeometry(0.34, 0.05, length).translate(0, 0, length / 2).rotateX(droop).rotateY(yaw).translate(0, 3.05, 0), '#24282b');
  return merge([
    hull,
    nose,
    box(1.2, 0.4, 2.2, 0, 2.6, 0.4, '#d8d4c8'),
    box(0.2, 0.6, 0.2, 0, 2.95, 0, STEEL),
    rod([0, 1.9, 2], [0, 2.4, 7.4], 0.42, '#d8d4c8'),
    outline([[7, 2.2], [7.3, 3.9], [7.9, 3.9], [7.8, 2.3]], 0.12, '#a93a22'),
    box(2, 0.08, 0.5, 0, 2.4, 6.6, '#a93a22'),
    blade(0.3, 5.6, 0.18), blade(1.9, 2.2, -0.5), blade(3.5, 5.2, 0.24), blade(5.1, 3.4, 0.05),
    rod([-1.1, 0.15, -1.8], [-1.1, 0.15, 1.9], 0.12, STEEL),
    rod([1.1, 0.15, -1.8], [1.1, 0.15, 1.9], 0.12, STEEL),
    rod([-1.1, 0.15, -0.9], [-0.6, 0.9, -0.7], 0.1, STEEL),
    rod([1.1, 0.15, 0.9], [0.6, 0.9, 0.7], 0.1, STEEL),
  ]);
}

export function marketStall() {
  const parts = [
    box(2.1, 0.1, 3.2, 0, 0.92, 0, '#7a5a38'),
    box(1.9, 0.75, 0.08, 0, 0.5, 1.5, '#6a4c30'),
    box(1.9, 0.75, 0.08, 0, 0.5, -1.5, '#6a4c30'),
  ];
  for (const [x, z] of [[-1, -1.55], [1, -1.55], [-1, 1.55], [1, 1.55]]) parts.push(rod([x, 0, z], [x, x < 0 ? 2.2 : 2.7, z], 0.07, '#d0cabb'));
  for (let i = 0; i < 6; i++) {
    const canopy = new THREE.BoxGeometry(2.7, 0.05, 0.58).rotateZ(0.23).translate(0, 2.48, -1.45 + i * 0.58);
    parts.push(paint(canopy, i % 2 ? '#d9d2c0' : '#b23a2a'));
  }
  return merge(parts);
}

/** Crates with fruit rolled out across the pavement. */
export function produce() {
  const random = createRandom(77);
  const parts = [
    box(0.7, 0.4, 0.5, 0, 0.2, 0, '#8a6a40'),
    box(0.7, 0.4, 0.5, 0.2, 0.2, 0.8, '#7a5a34'),
    paint(new THREE.BoxGeometry(0.7, 0.4, 0.5).rotateZ(1.2).translate(-0.6, 0.3, 0.35), '#8a6a40'),
  ];
  for (let i = 0; i < 34; i++) {
    const fruit = new THREE.IcosahedronGeometry(0.1 + random() * 0.05, 0);
    const spread = random() ** 0.6 * 1.9;
    const angle = random() * Math.PI * 2;
    fruit.translate(Math.cos(angle) * spread - 0.3, i < 10 ? 0.45 : 0.1, Math.sin(angle) * spread * 1.4 + 0.3);
    parts.push(paint(fruit, ['#d5641c', '#b3241c', '#6f9a2c', '#d9a41e'][i % 4]));
  }
  return merge(parts);
}

export function busShelter() {
  const roof = Array.from({ length: 2 }, (_, end) => {
    const z = end ? 2.2 : -2.2;
    const arc = Array.from({ length: 7 }, (_, i) => [-0.95 + i * 0.3, 2.44 + 0.26 * Math.sin((i / 6) * Math.PI * 0.8 + 0.3), z]);
    return [...arc, ...arc.map(([x, y]) => [x, y + 0.07, z]).reverse()];
  });
  const parts = [
    loft(roof, () => '#3a4046'),
    box(0.04, 1.8, 1.8, 0.72, 1.4, -1, '#33434b'),
    box(0.04, 0.7, 1.7, 0.72, 0.85, 1, '#33434b'),
    pipe([[0.72, 0.5, -1.7], [0.42, 0.55, -1.6], [0.42, 0.55, 0.9], [0.72, 0.5, 1]], 0.06, '#8a8f92', { sides: 5, steps: 8 }),
    ...posterCase(),
  ];
  for (const [x, z] of [[0.75, -2.05], [0.75, 0], [0.75, 2.05], [-0.7, -2.05]]) parts.push(pipe([[x, 0, z], [x, 2.55, z]], 0.05, '#3a4046', { sides: 7, steps: 1 }));
  return merge(parts);
}

/** Lit advert at the end of the shelter: a sunset coast, sun-bleached and half torn off. */
function posterCase() {
  const faces = (width, height, y, hex, depth = 0.16, x = 0) => box(width, height, depth, x, y, 2.05, hex, 0.05);
  return [
    box(1.34, 2, 0.12, 0, 1.4, 2.05, '#24282b'),
    faces(1.16, 0.62, 2, '#8a5230', 0.14),
    faces(1.16, 0.4, 1.5, '#a8743c', 0.14),
    faces(1.16, 0.34, 1.13, '#274a56', 0.14),
    faces(1.16, 0.44, 0.74, '#5c4a34', 0.14),
    faces(0.5, 0.09, 2.12, '#cfc4a8', 0.15, -0.22),
    faces(0.3, 0.05, 1.98, '#cfc4a8', 0.15, -0.32),
    paint(new THREE.CylinderGeometry(0.15, 0.15, 0.15, 14).rotateX(Math.PI / 2).translate(0.2, 1.42, 2.05), '#d8a860', 0.05),
    paint(new THREE.CircleGeometry(0.34, 5).translate(0.36, 0.72, 2.132), '#24282b'),
  ];
}

/** Slide, climbing frame and a swing with one chain snapped. */
export function playground() {
  const red = '#b5402c';
  const blue = '#2f6f94';
  const yellow = '#c9962a';
  const parts = [
    box(1.5, 0.12, 1.5, 0, 1.9, 0, yellow),
    paint(new THREE.BoxGeometry(0.75, 0.08, 3.4).rotateX(0.62).translate(0, 1.1, -2.1), blue),
    paint(new THREE.ConeGeometry(1.25, 0.9, 4).rotateY(Math.PI / 4).translate(0, 3.7, 0), red),
    rod([-2.6, 2.5, 3], [2.6, 2.5, 3], 0.12, red),
    rod([-1.2, 2.5, 3], [-1.2, 0.7, 3.4], 0.04, STEEL),
    rod([-0.7, 2.5, 3], [-0.7, 0.7, 3.4], 0.04, STEEL),
    box(0.6, 0.06, 0.3, -0.95, 0.68, 3.4, DARK),
    rod([0.9, 2.5, 3], [0.9, 0.5, 3.1], 0.04, STEEL),
    paint(new THREE.TorusGeometry(1.1, 0.07, 5, 16, Math.PI).translate(3.4, 0, 0.2), blue),
    paint(new THREE.TorusGeometry(1.1, 0.07, 5, 16, Math.PI).rotateY(Math.PI / 2).translate(3.4, 0, 0.2), yellow),
  ];
  for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) parts.push(rod([x, 0, z], [x, 3.4, z], 0.11, red));
  for (const x of [-2.6, 2.6]) parts.push(rod([x, 2.5, 3], [x, 0, 2.1], 0.1, red), rod([x, 2.5, 3], [x, 0, 3.9], 0.1, red));
  return merge(parts);
}

export function barrier() {
  const parts = [];
  for (const z of [-1.1, 1.1]) parts.push(rod([-0.35, 0, z], [0, 1.15, z], 0.07, STEEL), rod([0.35, 0, z], [0, 1.15, z], 0.07, STEEL));
  for (let i = 0; i < 8; i++) parts.push(box(0.07, 0.3, 0.36, 0, 0.95, -1.26 + i * 0.36, i % 2 ? '#d8d4c8' : '#c4471c'));
  parts.push(box(0.16, 0.16, 0.16, 0, 1.26, -1.1, '#ff8a18', 1));
  return merge(parts);
}

/** Hazard tape along x from 0 to 1 m units; tied at both ends, loose in the middle. */
export function tape() {
  const segments = 24;
  const strip = paint(new THREE.PlaneGeometry(6, 0.14, segments, 1).translate(0, 1, 0), '#ffffff');
  const { position, color, aGlow } = strip.attributes;
  for (let i = 0; i < position.count; i++) {
    const along = position.getX(i) / 6 + 0.5;
    const loose = Math.sin(along * Math.PI);
    aGlow.setX(i, loose);
    position.setY(i, position.getY(i) - loose * 0.22);
    if (Math.floor(i / 6) % 2) color.setXYZ(i, 0.02, 0.02, 0.02);
    else color.setXYZ(i, 0.75, 0.5, 0.02);
  }
  return strip;
}

/** A torn awning hung from a shopfront: fixed along the top edge, 4 m along z. */
export function awning() {
  const cloth = paint(new THREE.PlaneGeometry(4, 1.5, 12, 3), '#ffffff');
  const { position, color, aGlow } = cloth.attributes;
  for (let i = 0; i < position.count; i++) {
    const down = 0.5 - position.getY(i) / 1.5;
    const along = position.getX(i);
    const torn = along > 0.7 ? down * 0.7 : 0;
    position.setXYZ(i, along, -down * (0.5 + torn), down * (1.35 - torn * 1.1));
    aGlow.setX(i, down * (0.25 + torn));
    if (Math.floor((Math.floor(i / 6) % 12) / 1) % 2) color.setXYZ(i, 0.75, 0.72, 0.64);
  }
  return cloth.rotateY(-Math.PI / 2);
}

/** Heaved slab of road or pavement with a fractured rim. */
export const plate = () => paint(fracturedStone(createRandom(63), [2.2, 0.5, 2.4], 20), '#ffffff');

export function scaffold() {
  const parts = [];
  for (let level = 0; level < 5; level++) {
    const y = level * 2.1;
    const skew = level > 3 ? 1.2 : level * 0.12;
    for (const z of [-4.5, -1.5, 1.5, 4.5]) {
      for (const x of [-0.6, 0.6]) parts.push(rod([x - skew, y, z], [x - skew - (level > 2 ? 0.7 : 0.1), y + 2.1, z], 0.08, '#8d8f8c'));
    }
    if (level) parts.push(box(1.2, 0.07, level === 4 ? 4 : 9, -skew, y, level === 4 ? 2 : 0, '#7a6040'));
    parts.push(rod([-0.6 - skew, y, -4.5], [-0.6 - skew, y + 2.1, -1.5], 0.06, '#8d8f8c'), rod([-0.6 - skew, y + 2.1, 1.5], [-0.6 - skew, y, 4.5], 0.06, '#8d8f8c'));
  }
  return merge(parts);
}

export function boat() {
  const cabin = [[-0.2, 0.7, 1.35, 1.7, 4], [0.1, 0.82, 1.35, 2.7, 4], [2, 0.82, 1.35, 2.75, 4], [2.2, 0.7, 1.35, 2.5, 4]];
  return merge([
    shell(BOAT_HULL, 14, ([, y]) => (y < 0.55 ? '#7a2c20' : y > 1.36 ? '#8a6a44' : '#ffffff')),
    shell(cabin, 12, ([, y]) => (y > 1.95 && y < 2.5 ? '#121b21' : '#d5d0c2')),
    rod([0, 1.3, -0.8], [0.3, 6, -0.6], 0.09, '#8a8478'),
    rod([0.2, 3.4, -0.7], [0, 2.6, -4], 0.05, DARK),
    paint(new THREE.TorusGeometry(0.28, 0.08, 6, 12).rotateY(Math.PI / 2).translate(0.86, 2, 1.1), '#c8541c'),
  ]);
}

export function container() {
  const parts = [box(2.44, 2.6, 6.1, 0, 1.3, 0, '#ffffff')];
  for (let i = 0; i < 12; i++) parts.push(box(2.54, 2.3, 0.2, 0, 1.3, -2.8 + i * 0.51, '#c9c9c9'));
  parts.push(box(2.5, 0.14, 6.16, 0, 2.55, 0, '#a0a0a0'), box(2.5, 0.16, 6.16, 0, 0.08, 0, '#707070'));
  for (const x of [-0.6, 0.6]) parts.push(box(0.05, 2.3, 0.05, x, 1.3, 3.1, '#d8d8d8'));
  return dent(merge(parts), 0.035, 9);
}

/** Ship-to-shore gantry; the boom reaches out over the water at -x. */
export function quayCrane() {
  const blue = '#36586e';
  const parts = [box(46, 1.6, 2, -10, 34, 0, blue), box(5, 4, 5, 8, 37, 0, '#8d8f8c'), box(2.4, 2.4, 2.4, -14, 32, 0, '#c9c2b0')];
  for (const z of [-6, 6]) {
    for (const x of [-7, 9]) parts.push(rod([x, 0, z], [x * 0.9, 34, z * 0.35], 1.1, blue));
    parts.push(rod([-7, 12, z], [9, 12, z], 0.8, blue), rod([-7, 12, z], [8.4, 30, z * 0.42], 0.5, blue));
  }
  for (const x of [-7, 9]) parts.push(rod([x, 12, -6], [x, 12, 6], 0.8, blue));
  parts.push(rod([0, 35, 0], [0, 48, 0], 0.9, blue), rod([0, 48, 0], [-31, 35, 0], 0.3, blue), rod([0, 48, 0], [12, 35, 0], 0.3, blue));
  parts.push(rod([-14, 31, 0], [-14, 13, 0], 0.12, DARK), box(2.4, 0.4, 6, -14, 12.8, 0, '#c9962a'), box(0.5, 0.5, 0.5, 0, 48.6, 0, '#ff2010', 1));
  return merge(parts);
}

export function bollard() {
  return merge([
    paint(new THREE.CylinderGeometry(0.22, 0.3, 0.7, 8).translate(0, 0.35, 0), '#2a2c2e'),
    paint(new THREE.CylinderGeometry(0.36, 0.3, 0.2, 8).translate(0, 0.75, 0), '#3a3c3e'),
  ]);
}

export function beachHut() {
  const parts = [box(2.6, 1.9, 2.4, 0, 2.6, 0, '#c9b48a'), box(2.62, 0.5, 2.42, 0, 2.3, 0, '#2f6f80'), box(3.2, 0.14, 3.2, 0, 1.6, 0, '#8a6a44'), box(1.7, 0.9, 0.06, 0, 2.9, -1.22, DARK)];
  for (const [x, z] of [[-1.2, -1.1], [1.2, -1.1], [-1.2, 1.1], [1.2, 1.1]]) parts.push(rod([x * 1.3, -0.6, z * 1.2], [x, 1.7, z], 0.16, '#8a6a44'));
  parts.push(paint(new THREE.BoxGeometry(3, 0.12, 1.7).rotateX(0.35).translate(0, 3.8, -0.75), '#a2432c'));
  parts.push(paint(new THREE.BoxGeometry(3, 0.12, 1.7).rotateX(-0.35).translate(0, 3.8, 0.75), '#a2432c'));
  return merge(parts);
}

/** Wall-mounted evacuation sign for the tunnel: a green panel with a running arrow, readable from the road. */
export function exitSign() {
  const parts = [box(0.12, 0.85, 2.3, 0, 0, 0, '#0b5a34', 0.35)];
  const arrow = [[-0.95, 0], [-0.35, 0.32], [-0.35, 0.11], [0.5, 0.11], [0.5, -0.11], [-0.35, -0.11], [-0.35, -0.32]];
  parts.push(outline(arrow, 0.18, '#6dffb0'));
  parts.push(box(0.18, 0.36, 0.14, 0, -0.04, 0.78, '#6dffb0', 0.9), box(0.18, 0.13, 0.13, 0, 0.25, 0.72, '#6dffb0', 0.9));
  parts[1].attributes.aGlow.array.fill(0.9);
  return merge(parts);
}
