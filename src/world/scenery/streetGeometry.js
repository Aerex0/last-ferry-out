import * as THREE from 'three';
import { box, merge, paint } from '../geometry.js';
import { loft, pipe, roundedRing } from '../organic.js';

const IRON = '#3a4046';
const GLASS = { hex: '#2a373d', gloss: 0.9 };

/** Bus shelter with glass walls. Its poster hangs apart, see posters.js. */
export function busShelter() {
  const roof = [-2.2, 2.2].map((z) => {
    const arc = Array.from({ length: 7 }, (_, i) => [-0.95 + i * 0.3, 2.44 + 0.26 * Math.sin((i / 6) * Math.PI * 0.8 + 0.3), z]);
    return [...arc, ...arc.map(([x, y]) => [x, y + 0.07, z]).reverse()];
  });
  return merge([
    loft(roof, () => IRON),
    box(0.03, 1.8, 1.8, 0.72, 1.4, -1, GLASS), box(0.03, 0.7, 1.7, 0.72, 0.85, 1, GLASS),
    ...[0.5, 2.3].map((y) => box(0.05, 0.05, 4.1, 0.73, y, 0, IRON)),
    ...[-0.12, 0, 0.12].map((x) => box(0.09, 0.03, 2.7, 0.42 + x, 0.52, -0.4, { hex: '#7a6040', photo: 'planks' })),
    ...[-1.5, 0.7].map((z) => box(0.36, 0.05, 0.05, 0.54, 0.48, z, IRON)),
    box(1.34, 2, 0.12, 0, 1.4, 2.05, '#24282b'),
    ...[[0.75, -2.05], [0.75, 0], [0.75, 2.05], [-0.7, -2.05]].map(([x, z]) => pipe([[x, 0, z], [x, 2.55, z]], 0.05, IRON, { sides: 8, steps: 1 })),
  ]);
}

/** Tubular scaffolding five storeys high, torn away towards the top. */
export function scaffold() {
  const tube = (from, to, radius = 0.032) => pipe([from, to], radius, '#8d8f8c', { sides: 6, steps: 1 });
  const parts = [];
  for (let level = 0; level < 5; level++) {
    const y = level * 2.1;
    const skew = level > 3 ? 1.2 : level * 0.12;
    const lean = level > 2 ? 0.7 : 0.1;
    for (const z of [-4.5, -1.5, 1.5, 4.5]) {
      for (const x of [-0.6, 0.6]) parts.push(tube([x - skew, y, z], [x - skew - lean, y + 2.1, z]));
      parts.push(tube([-0.7 - skew, y + 0.06, z], [0.7 - skew, y + 0.06, z]));
    }
    for (const x of [-0.6, 0.6]) if (level < 4) parts.push(tube([x - skew, y + 1.05, -4.7], [x - skew, y + 1.05, 4.7], 0.026));
    if (level) {
      for (const [i, x] of [-0.42, -0.14, 0.14, 0.42].entries()) {
        const length = level === 4 ? 4 - i * 0.7 : 9 - ((level * 7 + i * 3) % 5) * 0.4;
        parts.push(box(0.26, 0.045, length, x - skew, y + 0.1, level === 4 ? 2 : 0, { hex: i % 2 ? '#7a6248' : '#8c7455', photo: 'planks' }));
      }
    }
    parts.push(tube([-0.6 - skew, y, -4.5], [-0.6 - skew, y + 2.1, -1.5], 0.026), tube([-0.6 - skew, y + 2.1, 1.5], [-0.6 - skew, y, 4.5], 0.026));
  }
  return merge(parts);
}

/** Suitcases, a rucksack and a cool box that somebody could not carry any further. */
export function luggage() {
  const suitcase = (width, height, depth, hex) => {
    const shell = loft([[-depth / 2, 0.9], [-depth / 2 + 0.05, 1], [depth / 2 - 0.05, 1], [depth / 2, 0.9]].map(([z, share]) => roundedRing(z, (width / 2) * share, 0.06, height * (0.94 + share * 0.06), 9, 16)), () => ({ hex, gloss: 0.15 }));
    const grip = pipe([[-width * 0.22, height, 0], [-width * 0.2, height + 0.09, 0], [width * 0.2, height + 0.09, 0], [width * 0.22, height, 0]], 0.014, '#1b1b1b', { sides: 5, steps: 8 });
    const ribs = [-0.32, 0, 0.32].map((x) => box(0.02, height * 0.8, depth + 0.02, x * width, height / 2 + 0.02, 0, hex));
    return merge([shell, grip, ...ribs]);
  };
  const rucksack = merge([
    paint(new THREE.SphereGeometry(0.22, 10, 8).scale(0.9, 1.25, 0.7).translate(0, 0.27, 0), { hex: '#4a5638', photo: 'plaster' }),
    paint(new THREE.SphereGeometry(0.13, 8, 6).scale(1, 0.9, 0.6).translate(0, 0.2, 0.15), { hex: '#3c4630', photo: 'plaster' }),
  ]);
  return merge([
    suitcase(0.46, 0.7, 0.26, '#7c2f2a').rotateY(0.5),
    suitcase(0.42, 0.6, 0.24, '#33505c').rotateZ(Math.PI / 2).rotateY(1.2).translate(0.85, 0.2, 0.5),
    suitcase(0.34, 0.5, 0.2, '#8a7a4a').rotateY(-0.7).translate(-0.6, 0, 0.55),
    rucksack.rotateX(0.35).rotateY(1).translate(0.25, 0, 0.95),
    box(0.5, 0.32, 0.34, -0.2, 0.16, -0.75, '#3f7d92'), box(0.53, 0.07, 0.37, -0.12, 0.36, -0.72, '#c9c6bb').rotateY(0.12),
  ]);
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

const AWNING = { length: 8.8, columns: 44, reach: 1.5, drop: 0.5, valance: 0.3 };

/**
 * Striped awning over one shop, fixed along its top edge: it runs along z and slopes out to -x. A red of 1 marks the pale
 * stripes and aGlow is how loose the cloth hangs. The frame of a torn one has let go of its far end.
 */
export function awning(isTorn) {
  const { length, columns, reach, drop, valance } = AWNING;
  const cloth = new THREE.PlaneGeometry(length, 1, columns, 4);
  const { position, uv } = cloth.attributes;
  for (let i = 0; i < position.count; i++) {
    const [column, row] = [i % (columns + 1), Math.floor(i / (columns + 1))];
    const along = position.getX(i);
    const out = Math.min(1, row / 3);
    const fallen = isTorn ? Math.max(0, along / length + 0.1) * out : 0;
    const scallop = row === 4 ? valance - (column % 2) * 0.08 : 0;
    position.setXYZ(i, -out * reach * (1 - fallen), -out * drop - scallop - fallen * 2.2, along);
    uv.setX(i, row === 4 ? 0.5 : fallen);
  }
  const sheet = cloth.toNonIndexed();
  sheet.computeVertexNormals();
  const looseness = sheet.attributes.uv;
  const { color, aGlow } = paint(sheet, '#000000').attributes;
  for (let i = 0; i < looseness.count; i++) {
    const column = Math.floor(i / 6) % columns;
    color.setX(i, Math.floor(column / 2) % 2);
    aGlow.setX(i, looseness.getX(i));
  }
  return sheet;
}

/** A pavement table with two chairs under a parasol. */
export function cafeTable() {
  const [IRON_LEG, WOOD, CLOTH] = ['#23282b', { hex: '#8a6239', photo: 'planks' }, { hex: '#b9502d', photo: 'plaster' }];
  const chair = (turn) => merge([
    ...[[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]].map(([x, z]) => pipe([[x * 1.2, 0, z * 1.2], [x, 0.45, z]], 0.012, IRON_LEG, { sides: 5, steps: 1 })),
    paint(new THREE.CylinderGeometry(0.21, 0.21, 0.035, 14).translate(0, 0.46, 0), WOOD),
    pipe([[-0.18, 0.46, 0.17], [-0.17, 0.84, 0.24], [0, 0.93, 0.25], [0.17, 0.84, 0.24], [0.18, 0.46, 0.17]], 0.014, IRON_LEG, { sides: 5, steps: 14 }),
    box(0.3, 0.12, 0.02, 0, 0.8, 0.24, WOOD),
  ]).translate(0, 0, 0.62).rotateY(turn);
  const canopy = new THREE.ConeGeometry(1.35, 0.5, 8, 1, true).translate(0, 2.42, 0);
  const lining = canopy.clone().scale(0.99, 0.99, 0.99);
  lining.index.array.reverse();
  const valance = new THREE.CylinderGeometry(1.35, 1.35, 0.17, 8, 1, true).translate(0, 2.1, 0);
  return merge([
    chair(0.4), chair(3.3),
    paint(new THREE.CylinderGeometry(0.36, 0.36, 0.035, 18).translate(0, 0.74, 0), WOOD),
    pipe([[0, 0, 0], [0, 2.7, 0]], 0.022, '#c9c4b6', { sides: 7, steps: 1 }),
    paint(new THREE.CylinderGeometry(0.24, 0.28, 0.07, 14).translate(0, 0.035, 0), IRON_LEG),
    paint(canopy, CLOTH), paint(lining, CLOTH), paint(valance, { hex: '#e8dcc0', photo: 'plaster' }),
  ]);
}
