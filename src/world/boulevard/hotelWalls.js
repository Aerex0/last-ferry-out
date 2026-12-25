import * as THREE from 'three';
import { box, merge, paint } from '../geometry.js';
import { beam, board, bothSides, repeat } from './parts.js';

export const FLOOR = 3.5;
export const GROUND = 5.2;
export const BAY = 2.9;
export const PINK = { hex: '#cf9c88', photo: 'plasterPeeling' };
export const FADED = { hex: '#d9b8a0', photo: 'plasterPeeling' };
export const STAINED = { hex: '#b98a78', photo: 'plasterPeeling' };
export const TRIM = { hex: '#e6dac2', photo: 'plasterPeeling' };
export const SLATE = { hex: '#58666a', photo: 'roofing' };
export const IRON = '#2f3433';
const PANE = { hex: '#1c2427', gloss: 0.9 };
const CURTAIN = { hex: '#b9a88a', photo: 'plaster' };
const BURGUNDY = '#7c2432';
const CREAM = '#e9dcc0';
const OPENING = { width: 1.35, height: 2.25, sill: 0.5 };
const THICK = 0.4;

const railing = (width, z) => [
  box(width, 0.06, 0.06, 0, 1.02, z, IRON), box(width, 0.05, 0.05, 0, 0.16, z, IRON),
  ...repeat(9, (i) => box(0.035, 0.86, 0.035, (i / 8 - 0.5) * (width - 0.06), 0.59, z, IRON)),
];

/** One window with its share of the wall, around x 0, from its floor at y 0 up; the front is at z 0. */
export function windowBay({ hasBalcony, isLit = false, wall = PINK }) {
  const { width, height, sill } = OPENING;
  const beside = (BAY - width) / 2;
  const glass = isLit ? { hex: '#ffca86', glow: 0.35 } : PANE;
  return merge([
    ...bothSides((side) => box(beside, FLOOR, THICK, (side * (width + beside)) / 2, FLOOR / 2, -THICK / 2, wall)),
    box(width, sill, THICK, 0, sill / 2, -THICK / 2, wall), box(width, FLOOR - sill - height, THICK, 0, (FLOOR + sill + height) / 2, -THICK / 2, wall),
    box(width, height, 0.04, 0, sill + height / 2, -0.3, glass), box(width * 0.24, height, 0.03, -width * 0.36, sill + height / 2, -0.26, CURTAIN),
    box(0.07, height, 0.08, 0, sill + height / 2, -0.25, TRIM), box(width, 0.07, 0.08, 0, sill + height * 0.68, -0.25, TRIM),
    ...bothSides((side) => box(0.16, height, 0.1, side * (width / 2 + 0.08), sill + height / 2, 0.03, TRIM)),
    box(width + 0.62, 0.2, 0.24, 0, sill + height + 0.12, 0.06, TRIM), box(width + 0.4, 0.12, 0.26, 0, sill - 0.05, 0.07, TRIM),
    ...(hasBalcony ? [box(2.3, 0.14, 0.95, 0, 0.05, 0.45, TRIM), ...railing(2.2, 0.88), ...bothSides((side) => [box(0.05, 0.05, 0.85, side * 1.1, 1.02, 0.45, IRON), box(0.2, 0.4, 0.5, side * 0.8, -0.2, 0.25, TRIM)])] : []),
  ]);
}

/** One arch of the arcade on the ground floor with the dark hall behind it. */
export function arcadeBay() {
  const [half, spring] = [1.05, 2.9];
  const shape = new THREE.Shape([[-BAY / 2, 0], [BAY / 2, 0], [BAY / 2, GROUND], [-BAY / 2, GROUND]].map((point) => new THREE.Vector2(...point)));
  const hole = new THREE.Path().moveTo(-half, 0).lineTo(-half, spring).absarc(0, spring, half, Math.PI, 0, true).lineTo(half, 0).lineTo(-half, 0);
  shape.holes.push(hole);
  const front = new THREE.ExtrudeGeometry(shape, { depth: 0.6, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -0.6);
  return merge([
    paint(front, TRIM), box(BAY, 0.35, 0.5, 0, GROUND - 0.1, 0.05, TRIM), box(0.4, 0.5, 0.2, 0, spring + half + 0.15, 0.05, TRIM),
    ...bothSides((side) => box(0.5, 0.25, 0.75, side * (BAY / 2 - 0.2), spring, -0.3, TRIM)),
    box(BAY, GROUND, 0.1, 0, GROUND / 2, -3.4, { hex: '#4d3a2c', photo: 'plaster' }), box(1.6, 3, 0.06, 0, 1.6, -3.3, PANE),
  ]);
}

/** A striped blind over an arch. A torn one has lost some of its strips, and others hang down. */
export function blind(random, isTorn) {
  const [strips, width] = [8, 2.5];
  return merge([
    ...bothSides((side) => beam([side * 1.25, 3.95, 0.05], [side * 1.25, 3.1, 1.75], 0.03, IRON)), box(width, 0.05, 0.05, 0, 3.1, 1.75, IRON),
    ...repeat(strips, (i) => {
      const fate = isTorn ? random() : 1;
      if (fate < 0.3) return [];
      const look = i % 2 ? BURGUNDY : CREAM;
      const x = ((i + 0.5) / strips - 0.5) * width;
      const wide = width / strips;
      if (fate < 0.55) return [box(wide, 1.4, 0.02, x, 3.2, 0.1, look).rotateX((random() - 0.5) * 0.1)];
      const cloth = new THREE.BoxGeometry(wide, 0.02, 1.92).rotateX(0.466).translate(x, 3.54, 0.9);
      return [paint(cloth, look), box(wide, 0.34, 0.02, x, 2.94, 1.77, look)];
    }),
  ]);
}

/** One bay of the steep slate roof with its dormer; it starts at y 0 over the wall and leans back. */
export function roofBay() {
  const slope = new THREE.BoxGeometry(BAY, 4.1, 0.2).rotateX(-0.42).translate(0, 1.9, -0.95);
  const gable = board([[-0.95, 0], [0.95, 0], [0.95, 1.9], [0, 2.55], [-0.95, 1.9]], 1.5, TRIM);
  return merge([
    paint(slope, SLATE), gable.translate(0, 0.35, 0.02), box(1.05, 1.4, 0.05, 0, 1.25, 0.03, PANE), box(0.06, 1.4, 0.08, 0, 1.25, 0.04, TRIM),
    ...bothSides((side) => paint(new THREE.BoxGeometry(1.35, 0.1, 1.9).rotateZ(-side * 0.6).translate(side * 0.55, 2.72, -0.75), SLATE)),
  ]);
}
