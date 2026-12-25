import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { box, merge, paint } from '../geometry.js';
import { pipe } from '../organic.js';
import { lettering } from './lettering.js';
import { beam, board, bothSides, copiesOf, ready, repeat, turned } from './parts.js';

const boards = (hex) => ({ hex, photo: 'planks' });
const WHITE = boards('#e6dcc6');
const GREY_WOOD = boards('#8b7d68');
const DARK_WOOD = boards('#5a4a39');
const THATCH = { hex: '#a98d5c', photo: 'roofing' };
const STEEL = { hex: '#8e8b82', photo: 'metal' };
const HOLLOW = '#17120e';
const LAMPLIGHT = { hex: '#ffcf87', glow: 1 };

/** A bathing hut with a gabled roof and striped boards; the door faces +z. */
function cabin(hex, isOpen) {
  const [half, wall, top, depth] = [1.05, 2.05, 2.95, 2.3];
  const paintwork = boards(hex);
  const stripes = repeat(7, (i) => {
    const [from, to] = [-half + (i / 7) * half * 2, -half + ((i + 1) / 7) * half * 2];
    const rise = (x) => wall + (top - wall) * (1 - Math.abs(x) / half);
    const corners = from < 0 && to > 0 ? [[from, 0], [to, 0], [to, rise(to)], [0, top], [from, rise(from)]] : [[from, 0], [to, 0], [to, rise(to)], [from, rise(from)]];
    return bothSides((side) => board(corners, 0.05, i % 2 ? WHITE : paintwork).translate(0, 0, side > 0 ? depth / 2 : -depth / 2 + 0.05));
  });
  return [
    ...stripes, ...bothSides((side) => box(0.05, wall, depth, side * half, wall / 2, 0, paintwork)),
    ...bothSides((side) => paint(new THREE.BoxGeometry(1.52, 0.07, depth + 0.5).rotateZ(-side * 0.708).translate(side * 0.58, 2.5, 0.05), GREY_WOOD)),
    box(0.92, 1.86, 0.06, 0, 0.98, depth / 2 + 0.03, isOpen ? HOLLOW : paintwork), ...bothSides((side) => box(0.09, 1.95, 0.1, side * 0.5, 0.98, depth / 2 + 0.05, WHITE)), box(1.1, 0.1, 0.1, 0, 1.98, depth / 2 + 0.05, WHITE),
    ...(isOpen ? [box(0.88, 1.84, 0.05, 0, 0.98, 0, paintwork).translate(-0.44, 0, 0).rotateY(-2).translate(0.46, 0, depth / 2 + 0.08)] : []),
    box(2.2, 0.16, 0.6, 0, 0.06, depth / 2 + 0.35, GREY_WOOD),
  ];
}

/** Ten bathing huts along x, no two the same colour. The wind has thrown some over and the sand has filled others. */
export function cabinRow() {
  const hexes = ['#2f7f86', '#c8542f', '#e0ab3a', '#8fb8b0', '#a83a3a', '#355f8a', '#d98f6a', '#5f8f56', '#c7a24a', '#7d5a8c'];
  const fates = { 3: { roll: 0.24, y: -0.25 }, 6: { roll: 1.52, y: 1, along: 0.7 }, 7: { y: -0.75, pitch: 0.1 }, 9: { yaw: 0.6, pitch: -0.2, y: -0.2, z: -0.9 } };
  return ready(merge(hexes.flatMap((hex, i) => {
    const { roll = 0, pitch = 0, yaw = ((i * 7) % 5 - 2) * 0.03, along = 0, y = 0, z = 0 } = fates[i] ?? {};
    return cabin(hex, i % 4 === 1).map((part) => part.rotateX(pitch).rotateZ(-roll).rotateY(yaw).translate((i - 4.5) * 2.9 + along, y, z));
  })));
}

/** A round roof of palm leaves with a ragged edge. */
function thatch(radius, height, random) {
  const layers = repeat(3, (layer) => {
    const [low, high] = [layer / 3, (layer + 1.35) / 3];
    return repeat(22, (i) => {
      const leaf = new THREE.PlaneGeometry(((radius * (1.08 - low)) / 22) * 7.6, (high - low) * Math.hypot(radius, height) + random() * 0.35, 1, 1);
      const lift = Math.atan2(height, radius);
      return paint(leaf.rotateX(-Math.PI / 2 + lift).translate(0, height * (1 - (low + high) / 2), radius * ((low + high) / 2) + random() * 0.1).rotateY((i / 22) * Math.PI * 2 + layer), { ...THATCH, hex: ['#b0935f', '#997b4c', '#8a7046'][(i + layer) % 3] });
    });
  });
  return [turned([[radius * 0.97, 0], [0, height * 0.97]], 14, DARK_WOOD), ...layers];
}

/** The beach bar: a counter under two thatched roofs, stools, lamps on strings and a board with its name. It faces +z. */
export function beachBar() {
  const random = createRandom(7);
  const posts = repeat(4, (i) => bothSides((side) => beam([-4.5 + i * 3, 0, side * 2.2], [-4.5 + i * 3 + (random() - 0.5) * 0.2, 3, side * 2.1], 0.2, DARK_WOOD)));
  const bottles = repeat(16, (i) => box(0.1, 0.3 + random() * 0.14, 0.1, -3.4 + i * 0.44, 2.05, -1.9, ['#3f6b46', '#8a4a24', '#c9a24a', '#5a7f8a'][i % 4]));
  const strings = bothSides((side) => {
    const at = (t) => [side * (3 + t * 7), 3.9 - Math.sin(t * Math.PI) * 0.8 - t * 0.6, 2.6 + t * 1.5];
    return [pipe([0, 0.25, 0.5, 0.75, 1].map(at), 0.02, HOLLOW, { sides: 3, steps: 8 }), ...repeat(7, (i) => box(0.15, 0.18, 0.15, ...at((i + 0.5) / 7), LAMPLIGHT)), beam([side * 10, 0, 4.1], [side * 10, 3.4, 4.1], 0.14, DARK_WOOD)];
  });
  return ready(merge([
    box(11, 0.24, 6.6, 0, 0.12, 0.4, GREY_WOOD), ...posts,
    ...thatch(4, 1.9, random).map((part) => part.translate(-2.4, 2.9, 0)), ...thatch(4.1, 2.2, random).map((part) => part.rotateZ(-0.13).translate(2.9, 2.7, 0)),
    box(9, 1.05, 0.12, 0, 0.75, 1.6, boards('#2f7f86')), ...repeat(12, (i) => box(0.3, 1, 0.05, -4.1 + i * 0.75, 0.75, 1.68, boards(i % 2 ? '#e0ab3a' : '#c8542f'))), box(9.4, 0.12, 0.85, 0, 1.32, 1.7, GREY_WOOD),
    box(8.6, 1.9, 0.1, 0, 1.25, -2.1, DARK_WOOD), box(7.6, 0.08, 0.4, 0, 1.86, -1.9, GREY_WOOD), ...bottles,
    ...repeat(5, (i) => [turned([[0.24, 0.7], [0.24, 0.78], [0, 0.78]], 9, boards('#c8542f')), turned([[0.2, 0], [0.04, 0.05], [0.04, 0.7]], 7, STEEL)].map((part) => (i === 3 ? part.rotateX(1.5).translate(1.6, 0.44, 3.2) : part.translate(-3.4 + i * 1.5, 0.24, 2.8)))),
    box(6.4, 1.3, 0.12, 0, 4.25, 2.3, boards('#25424a')), ...lettering('COCO BAR', 0.82, { hex: '#ffc55a', glow: 0.35 }, { weight: 0.18, gap: 0.26 }).map((letter) => letter.translate(0, 3.85, 2.38)),
    ...bothSides((side) => beam([side * 2.8, 2.6, 2.1], [side * 2.8, 4.9, 2.25], 0.12, DARK_WOOD)), ...strings,
  ]));
}

/** Nets hung on poles to dry, with their floats, pots and a heap of rope. */
export function netRack() {
  const random = createRandom(19);
  const [width, posts] = [9, 4];
  const x = (t) => (t - 0.5) * width;
  const sag = (t, row) => 2.5 - row * 0.42 - Math.abs(Math.sin(t * Math.PI * 3)) * (0.25 + row * 0.1);
  const strands = [
    ...repeat(6, (row) => pipe(repeat(13, (i) => [[x(i / 12), sag(i / 12, row), 0.12 * Math.sin(i * 1.7 + row)]]), 0.018, '#2f5f5a', { sides: 3, steps: 26 })),
    ...repeat(37, (i) => beam([x(i / 36), sag(i / 36, 0), 0.05], [x(i / 36) + 0.1, sag(i / 36, 5) - 0.1, 0.1 * Math.sin(i)], 0.02, '#2f5f5a')),
  ];
  const pot = merge([...bothSides((side) => paint(new THREE.TorusGeometry(0.32, 0.03, 4, 12).rotateY(Math.PI / 2).translate(side * 0.38, 0.34, 0), DARK_WOOD)), ...repeat(8, (i) => box(0.8, 0.035, 0.035, 0, 0.34 + Math.sin((i / 8) * Math.PI * 2) * 0.32, Math.cos((i / 8) * Math.PI * 2) * 0.32, GREY_WOOD))]);
  return ready(merge([
    ...repeat(posts, (i) => beam([x(i / (posts - 1)), -0.2, 0], [x(i / (posts - 1)) + (random() - 0.5) * 0.3, 2.75, (random() - 0.5) * 0.3], 0.14, GREY_WOOD)), pipe([[x(0), 2.6, 0], [x(0.5), 2.52, 0], [x(1), 2.6, 0]], 0.05, GREY_WOOD, { sides: 5, steps: 6 }),
    ...strands, ...repeat(13, (i) => paint(new THREE.SphereGeometry(0.12, 7, 5).translate(x((i + 0.5) / 13), sag((i + 0.5) / 13, 5) - 0.1, 0.05), i % 3 ? '#d86a28' : '#e6dcc6')),
    copiesOf(pot, [{ x: -3.4, z: 1.3 }, { x: -2.4, z: 1.5, yaw: 0.3 }, { x: -2.9, y: 0.6, z: 1.4, yaw: 0.1 }, { x: 2.6, z: 1.6, yaw: 1.2 }]),
    ...repeat(4, (i) => paint(new THREE.TorusGeometry(0.5 - i * 0.07, 0.06, 5, 14).rotateX(Math.PI / 2).translate(0.6, 0.07 + i * 0.1, 1.5), '#b99f6a')),
  ]));
}

/** A sea buoy as tall as a house, torn off its chain. It stands upright on y 0. */
export function buoy() {
  const red = { hex: '#b2402c', photo: 'metal' };
  const corner = (i, radius, y) => [Math.cos((i / 4) * Math.PI * 2) * radius, y, Math.sin((i / 4) * Math.PI * 2) * radius];
  return ready(merge([
    turned([[0.4, 0], [1.6, 0.5], [2.5, 1.5], [2.6, 2.5], [2.35, 3.1], [0, 3.25]], 20, red), turned([[2.64, 1.9], [2.72, 2.1], [2.64, 2.3]], 20, '#2a2724'),
    ...repeat(4, (i) => [beam(corner(i, 1.5, 3), corner(i, 0.65, 7.4), 0.14, red), ...[4, 5.2, 6.4].map((y) => beam(corner(i, 1.5 - (y - 3) * 0.19, y), corner(i + 1, 1.5 - (y - 3) * 0.19, y), 0.08, STEEL)), beam(corner(i, 1.31, 4), corner(i + 1, 1.08, 5.2), 0.06, STEEL)]),
    turned([[0.95, 7.4], [0.95, 7.55], [0, 7.55]], 12, STEEL), turned([[0.3, 7.5], [0.34, 8.3], [0.2, 8.5], [0, 8.6]], 10, { hex: '#ff5a3a', glow: 0.5 }), turned([[0.1, 5.9], [0.28, 5.7], [0.42, 5.1]], 10, { hex: '#8a6a34', photo: 'metal' }),
    pipe([[0.4, 0.1, 0], [1.6, -0.1, 0.8], [3.4, 0, 0.6], [4.8, 0.02, 1.8], [6.2, -0.1, 1.6]], 0.12, { hex: '#6d4632', photo: 'rust' }, { sides: 5, steps: 18 }),
    box(1.6, 1, 0.06, 0, 5.6, 1, '#e0ab3a'),
  ]));
}

/** A block of a breakwater: four stout legs. */
export function tetrapod() {
  const leg = () => new THREE.CylinderGeometry(0.36, 0.62, 1.5, 9).translate(0, 0.72, 0);
  const look = { hex: '#a9a08d', photo: 'concrete' };
  return ready(merge([paint(leg(), look), ...repeat(3, (i) => paint(leg().rotateZ(1.91).rotateY((i / 3) * Math.PI * 2), look))]).translate(0, 0.72, 0));
}
