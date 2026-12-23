import * as THREE from 'three';
import { blinking, part, transform } from './modelBuilder.js';
import { COLORS } from './palette.js';

const { black, chassis, glass, amberGlow, redGlow, whiteGlow, white, silver, steel } = COLORS;

const wheel = (x, z, radius = 0.4) => part('wheel', white, [x, radius, z], [0.34, radius * 2, radius * 2]);

const car = (color) => [
  part('carBody', color, [0, 0, 0]),
  part('carGlass', glass, [0, 0, 0]),
  part('paint', color, [0, 1.35, 0.24], [1.4, 0.07, 1.05]),
  part('matte', black, [0.79, 1.11, 0.24], [0.08, 0.5, 0.12]),
  part('matte', black, [-0.79, 1.11, 0.24], [0.08, 0.5, 0.12]),
  part('matte', chassis, [0, 0.29, 0], [1.6, 0.12, 4]),
  part('pipe', steel, [0.35, 0.21, 0.3], [0.13, 3.1, 0.13], [Math.PI / 2, 0, 0]),
  part('matte', black, [0, 0.45, -2.2], [1.2, 0.2, 0.08]),
  wheel(0.9, -1.4),
  wheel(-0.9, -1.4),
  wheel(0.9, 1.4),
  wheel(-0.9, 1.4),
  part('glow', whiteGlow, [0.6, 0.6, -2.19], [0.36, 0.09, 0.06]),
  part('glow', whiteGlow, [-0.6, 0.6, -2.19], [0.36, 0.09, 0.06]),
  part('glow', redGlow, [0, 0.74, 2.21], [1.6, 0.08, 0.04]),
  blinking(part('glow', amberGlow, [0.82, 0.6, 2.2], [0.24, 0.17, 0.08])),
  blinking(part('glow', amberGlow, [-0.82, 0.6, 2.2], [0.24, 0.17, 0.08])),
  blinking(part('glow', amberGlow, [0.82, 0.52, -2.18], [0.24, 0.14, 0.08])),
  blinking(part('glow', amberGlow, [-0.82, 0.52, -2.18], [0.24, 0.14, 0.08])),
];

const rolled = (parts, roll, x, y) =>
  transform(parts, new THREE.Matrix4().makeRotationZ(roll).setPosition(x, y, 0));

const onRoof = (color) => rolled(car(color), Math.PI, 0, 1.4);
const onSide = (color) => rolled(car(color), Math.PI / 2, 0.7, 0.93);
const tipped = (color) => rolled(car(color), Math.PI - 0.22, -0.12, 1.55);
const stalled = (color) => rolled(car(color), 0.05, 0, 0);

export const carModels = () => [
  onRoof(white),
  onSide(COLORS.red),
  tipped(silver),
  stalled(COLORS.blue),
  onSide(white),
  onRoof(COLORS.red),
  stalled(silver),
  onSide(COLORS.teal),
];

const bus = (color) => {
  const parts = [
    part('paint', color, [0, 1.6, 0], [2.6, 2.6, 9.5]),
    part('paint', white, [0, 2.93, 0], [2.4, 0.12, 9.2]),
    part('matte', chassis, [0, 0.33, 0], [2.3, 0.25, 9]),
    part('glass', glass, [0, 2, -4.76], [2.3, 1.3, 0.08]),
    part('glow', redGlow, [0.9, 0.9, 4.76], [0.35, 0.3, 0.06]),
    part('glow', redGlow, [-0.9, 0.9, 4.76], [0.35, 0.3, 0.06]),
    part('matte', chassis, [0, 3.03, -2], [1.4, 0.14, 1.8]),
    part('matte', chassis, [0, 3.03, 1.8], [1.4, 0.14, 2.4]),
    part('matte', black, [0, 3.01, 0], [1.9, 0.08, 0.5]),
    blinking(part('glow', amberGlow, [1.15, 2.75, 4.76], [0.24, 0.2, 0.08])),
    blinking(part('glow', amberGlow, [-1.15, 2.75, 4.76], [0.24, 0.2, 0.08])),
    blinking(part('glow', amberGlow, [1.15, 2.75, -4.76], [0.24, 0.2, 0.08])),
    blinking(part('glow', amberGlow, [-1.15, 2.75, -4.76], [0.24, 0.2, 0.08])),
  ];
  for (const side of [-1.31, 1.31]) {
    parts.push(part('matte', white, [side, 1.2, 0], [0.02, 0.22, 9.45]));
    for (let i = 0; i < 6; i++) {
      parts.push(
        part('glass', i % 4 === 2 ? COLORS.shard : glass, [side, 2.15, -3.7 + i * 1.45], [0.05, 0.9, 1.15]),
      );
    }
    for (const z of [-3.2, 2.6, 3.6]) parts.push(wheel(side * 0.93, z, 0.52));
  }
  return parts;
};

const busOnSide = (color) => rolled(bus(color), Math.PI / 2, 1.6, 1.3);

export const busModels = () => [busOnSide(COLORS.red), busOnSide(COLORS.blue), busOnSide(COLORS.yellow)];
