import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { box, merge, paint } from '../geometry.js';
import { fracturedStone, pipe } from '../organic.js';
import { lettering } from './lettering.js';
import { beam, board, bothSides, ready, repeat, turned } from './parts.js';

const DEPTH = 7;
const plaster = (hex) => ({ hex, photo: 'plasterPeeling' });
const planks = (hex) => ({ hex, photo: 'planks' });
const TRIM = planks('#e8dec8');
const PANE = { hex: '#182024', gloss: 0.9 };
const LIT = { hex: '#ffc87e', glow: 0.45 };
const SHUTTER = { hex: '#8d9790', photo: 'shutterRusted' };
const STEEL = { hex: '#8d8a80', photo: 'metal' };
const HOLLOW = '#14100d';

/** A striped awning over the front, `width` metres wide; torn strips hang down. */
const awning = (width, height, hex, random, isTorn) => repeat(Math.round(width / 0.55), (i) => {
  const wide = 0.55;
  const x = (i + 0.5) * wide - width / 2;
  const look = i % 2 ? hex : '#e9dec6';
  if (isTorn && random() < 0.35) return random() < 0.5 ? [] : [box(wide, 1.3, 0.02, x, height - 0.6, 0.12, look)];
  return [paint(new THREE.BoxGeometry(wide, 0.03, 2).rotateX(0.38).translate(x, height - 0.36, 0.95), look), box(wide, 0.32, 0.03, x, height - 0.88, 1.88, look)];
});

/** What stands on the roofs, larger than life; it is turned to those who come along from +x. */
const FIGURES = {
  cone: () => [
    turned([[0.02, 0], [0.95, 2.9], [1.02, 3], [0, 3.05]], 12, { hex: '#c9954e', photo: 'planks' }), paint(new THREE.SphereGeometry(1.05, 14, 10).translate(0, 3.5, 0), '#e8b7a6'),
    paint(new THREE.SphereGeometry(0.82, 14, 10).translate(0.18, 4.7, 0), '#efe4c8'), paint(new THREE.SphereGeometry(0.22, 8, 6).translate(0.3, 5.6, 0), '#b2342a'), beam([-0.4, 5, 0], [-1.1, 6.2, 0.2], 0.22, '#8a5a34'),
  ].map((part) => part.rotateZ(-0.24)),
  fish: () => {
    const outline = [[-2.9, 0], [-2.2, 0.75], [-0.8, 1.2], [0.8, 1], [2, 0.42], [3.1, 1.25], [2.75, 0], [3.1, -1.1], [2, -0.4], [0.8, -0.85], [-0.8, -0.95], [-2.2, -0.6]];
    return [
      board(outline, 0.4, { hex: '#4f8a94', photo: 'panels' }), board(outline.map(([x, y]) => [x * 0.86, y * 0.62 - 0.12]), 0.42, { hex: '#cfd6cc', photo: 'panels' }).translate(-0.05, 0, 0.02), paint(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 12).rotateX(Math.PI / 2).translate(-2, 0.24, 0.05), HOLLOW),
      board([[-0.3, 1], [1, 1.75], [0.9, 0.85]], 0.2, { hex: '#d8702a', photo: 'panels' }).translate(0, 0, -0.1), ...bothSides((side) => beam([side * 1.2, -1.9, -0.2], [side * 1.2, -0.5, -0.2], 0.12, STEEL)),
    ].map((part) => part.rotateZ(0.09).translate(0, 1.9, 0));
  },
  surfboard: () => [
    board(repeat(24, (i) => { const angle = (i / 24) * Math.PI * 2; return [[Math.cos(angle) * 0.75 * (1 - 0.12 * Math.sin(angle)), 2.9 + Math.sin(angle) * 2.9]]; }), 0.16, planks('#e6d3a2')),
    box(0.16, 5.2, 0.18, 0, 2.9, -0.07, '#a83c2a'), ...[1.6, 2.1].map((y) => box(1.4, 0.24, 0.18, 0, y, -0.07, '#2f7f86')), beam([0, 2.8, -0.2], [0, 0, -1.7], 0.12, STEEL),
  ].map((part) => part.rotateZ(0.16)),
};

/** A single-storey shop with a tall board over its front; it stands on x 0 and faces +z. */
function shop({ width, height = 3.5, wall, sign, back, letters = '#efe4c8', isLit = false, stripes, isTorn = false, isClosed = false, figure, figureX = 0 }, random) {
  const signHeight = 1.25;
  const windowWidth = (width - 2.4) / 2;
  const openings = bothSides((side) => {
    const x = side * (windowWidth / 2 + 0.85);
    if (isClosed) return [box(windowWidth, 2.5, 0.1, x, 1.35, 0.03, SHUTTER)];
    return [box(windowWidth, 1.75, 0.08, x, 1.65, 0.01, side > 0 === isLit ? LIT : PANE), box(windowWidth + 0.2, 0.12, 0.3, x, 0.74, 0.12, TRIM), ...repeat(3, (i) => box(0.08, 1.8, 0.14, x + (i - 1) * (windowWidth / 2), 1.65, 0.04, TRIM))];
  });
  return [
    box(width, height, DEPTH, 0, height / 2, -DEPTH / 2, plaster(wall)), box(width + 0.24, 0.22, DEPTH + 0.24, 0, height + 0.1, -DEPTH / 2, TRIM), ...openings,
    box(1.1, 2.35, 0.08, 0, 1.2, 0.02, isClosed ? SHUTTER : HOLLOW), box(1.3, 0.12, 0.16, 0, 2.42, 0.05, TRIM),
    box(width - 0.5, signHeight, 0.18, 0, height + 0.78, -0.1, planks(back)), box(width - 0.3, 0.1, 0.26, 0, height + 0.78 + signHeight / 2, -0.1, TRIM),
    ...lettering(sign, 0.78, isLit ? { hex: '#ffbe62', glow: 0.35 } : planks(letters), { weight: 0.2, gap: 0.32, depth: 0.05 }).map((letter) => letter.translate(0, height + 0.4, 0.04)),
    ...(stripes ? awning(Math.round((width - 0.8) / 0.55) * 0.55, 3.15, stripes, random, isTorn) : []),
    ...(figure ? FIGURES[figure]().map((part) => part.rotateY(0.75).translate(figureX, height + 0.15, -2.2)) : []),
    box(1.3, 0.8, 1, -width / 4, height + 0.5, -4.6, STEEL), pipe([[width / 3, height, -5], [width / 3, height + 1.8, -5], [width / 3 + 0.5, height + 2, -5]], 0.09, STEEL, { sides: 6, steps: 6 }),
  ];
}

/** What is left of a shop that has fallen in: two walls, beams and its board among the rubble. */
const ruin = (width, sign, random) => [
  box(0.3, 2.9, DEPTH, -width / 2, 1.45, -DEPTH / 2, plaster('#cdb08c')), box(width, 2.2, 0.3, 0, 1.1, -DEPTH, plaster('#cdb08c')), box(width * 0.3, 1.1, 0.3, width * 0.3, 2.7, -DEPTH, plaster('#cdb08c')),
  ...repeat(7, (i) => beam([-width / 2 + 0.2 + i * 1.3, 2.6 - i * 0.3, -DEPTH + 0.4], [-width / 2 + 1 + i * 1.4, 0.2, -0.6 - random()], 0.18, planks('#5f4e3c'))),
  ...repeat(26, () => paint(fracturedStone(random, [0.4 + random(), 0.3 + random() * 0.5, 0.4 + random()], 9).translate((random() - 0.5) * width, 0.15 + random() * 0.4, -random() * DEPTH), random() < 0.6 ? plaster('#cdb08c') : { hex: '#9a6a52', photo: 'brick' })),
  ...[box(width * 0.6, 1.2, 0.16, 0, 0, 0, planks('#25424a')), ...lettering(sign, 0.72, planks('#efe4c8'), { weight: 0.2, gap: 0.3, depth: 0.05 }).map((letter) => letter.translate(0, -0.36, 0.13))].map((part) => part.rotateZ(-0.3).rotateX(-0.35).translate(0.6, 1.25, 0.5)),
];

const ROWS = [
  [
    { width: 11, wall: '#d9b48e', sign: 'BAIT', back: '#2f6f73', stripes: '#2f7f86', figure: 'fish', figureX: 1 },
    { width: 9, wall: '#c9d3c4', sign: 'SHELLS', back: '#a83c2a', isClosed: true },
    { width: 12, height: 3.8, wall: '#e6c3ae', sign: 'ICES', back: '#c8542f', stripes: '#c8542f', isLit: true, figure: 'cone', figureX: -3.4 },
    { ruined: true, width: 10, sign: 'CHIPS' },
    { width: 10, wall: '#d8cba4', sign: 'POSTCARDS', back: '#355f8a', stripes: '#355f8a', isTorn: true },
  ],
  [
    { width: 10, wall: '#cfd8d6', sign: 'DINER', back: '#a83a3a', isLit: true, stripes: '#a83a3a' },
    { width: 12, height: 3.7, wall: '#e0b98a', sign: 'SURF', back: '#2f7f86', stripes: '#e0ab3a', figure: 'surfboard', figureX: 3.6, isTorn: true },
    { width: 9, wall: '#d6a58c', sign: 'NOVELTIES', back: '#5b4a70', isClosed: true },
    { width: 11, wall: '#d9cfae', sign: 'CAMERAS', back: '#25424a', stripes: '#5f8f56' },
  ],
];

/** A row of low beach shops along x that face +z, one of two. */
export function shopRow(index) {
  const random = createRandom(23 + index);
  const gap = 0.7;
  const row = ROWS[index];
  let from = -row.reduce((sum, { width }) => sum + width + gap, -gap) / 2;
  return ready(merge(row.flatMap((plan) => {
    const x = from + plan.width / 2;
    from += plan.width + gap;
    const parts = plan.ruined ? ruin(plan.width, plan.sign, random) : shop(plan, random);
    return parts.map((part) => part.translate(x, 0, 0));
  })));
}
