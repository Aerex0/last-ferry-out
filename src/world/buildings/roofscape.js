import * as THREE from 'three';
import { PART } from './surface.js';

const cylinder = (radius, height, x, y, z, top = radius, sides = 12) =>
  new THREE.CylinderGeometry(top, radius, height, sides).translate(x, y + height / 2, z);

const mast = (length, thickness, lean, x, y, z) =>
  new THREE.CylinderGeometry(thickness * 0.4, thickness, length, 5).translate(0, length / 2, 0).rotateZ(lean).translate(x, y, z);

const box = (depth, height, width, x, y, z) => new THREE.BoxGeometry(depth, height, width).translate(x, y + height / 2, z);

const chimneyStack = (add, x, y, z) => {
  add(box(0.8, 2.6, 1.5, x, y, z), PART.masonry, 0.85);
  add(box(1, 0.18, 1.7, x, y + 2.5, z), PART.trim);
  for (const along of [-0.4, 0.4]) add(cylinder(0.17, 0.6, x, y + 2.66, z + along, 0.13, 8), PART.tiles, 0.8);
};

/** Flat face between corners in counterclockwise order; `size` is its width and height in metres. */
const plane = (surface, corners, [width, height], part, shade) =>
  surface.polygon(corners, corners.length === 3 ? [[0, 0], [width, 0], [width / 2, height]] : [[0, 0], [width, 0], [width, height], [0, height]], part, shade);

const PIECES = {
  /** Tiled roof whose ridge runs along the street, with two dormers and a chimney. */
  eavesRoof(add, x, y, z, { depth, width, rise }, surface) {
    const [front, back, near, far, ridge] = [x - depth / 2, x + depth / 2, z - width / 2, z + width / 2, y + rise];
    const slope = [width, Math.hypot(depth / 2 + 0.5, rise + 0.2)];
    plane(surface, [[front - 0.5, y - 0.2, near], [front - 0.5, y - 0.2, far], [x, ridge, far], [x, ridge, near]], slope, PART.tiles);
    plane(surface, [[back + 0.5, y - 0.2, far], [back + 0.5, y - 0.2, near], [x, ridge, near], [x, ridge, far]], slope, PART.tiles);
    plane(surface, [[front, y, far], [back, y, far], [x, ridge, far]], [depth, rise], PART.masonry, 0.9);
    plane(surface, [[back, y, near], [front, y, near], [x, ridge, near]], [depth, rise], PART.masonry, 0.9);
    add(box(0.5, 0.26, width, front - 0.28, y - 0.4, z), PART.trim, 0.8);
    add(box(0.3, 0.16, width, x, ridge - 0.08, z), PART.tiles, 0.8);
    for (const along of [-width * 0.24, width * 0.24]) {
      add(box(2.4, 1.5, 1.5, front + 2, y + 0.55, z + along), PART.trim, 0.75);
      add(box(2.7, 0.14, 1.8, front + 1.95, y + 2.05, z + along), PART.tiles, 0.9);
      plane(surface, [[front + 0.79, y + 0.75, z + along - 0.52], [front + 0.79, y + 0.75, z + along + 0.52], [front + 0.79, y + 1.9, z + along + 0.52], [front + 0.79, y + 1.9, z + along - 0.52]], [1, 1], PART.curtain);
    }
    chimneyStack(add, x + 0.9, ridge - 1, far - 0.9);
  },
  /** Tiled roof that ends in a stepped gable above the street. */
  gableRoof(add, x, y, z, { depth, width, rise }, surface) {
    const [front, back, near, far, ridge] = [x - depth / 2, x + depth / 2, z - width / 2, z + width / 2, y + rise];
    const slope = [depth, Math.hypot(width / 2, rise)];
    plane(surface, [[back, y, near], [front, y, near], [front, ridge, z], [back, ridge, z]], slope, PART.tiles);
    plane(surface, [[front, y, far], [back, y, far], [back, ridge, z], [front, ridge, z]], slope, PART.tiles);
    plane(surface, [[front, y, near], [front, y, far], [front, ridge, z]], [width, rise], PART.masonry);
    plane(surface, [[back, y, far], [back, y, near], [back, ridge, z]], [width, rise], PART.masonry, 0.9);
    const steps = 5;
    for (let i = 0; i < steps; i++) {
      const half = (width / 2) * (1 - (i + 0.5) / steps);
      const height = rise / steps;
      for (const side of [-1, 1]) {
        add(box(0.42, height + 0.5, width / steps / 2 + 0.06, front, y + height * i, z + side * half), PART.masonry, 0.95);
        add(box(0.6, 0.12, width / steps / 2 + 0.2, front, y + height * (i + 1) + 0.44, z + side * half), PART.trim);
      }
    }
    add(box(0.42, 1.5, 1.5, front, ridge - 0.7, z), PART.masonry, 0.95);
    add(box(0.66, 0.16, 1.8, front, ridge + 0.8, z), PART.trim);
    add(box(0.3, 1.7, 1.24, front - 0.12, y + 1, z), PART.trim, 0.9);
    plane(surface, [[front - 0.28, y + 1.12, z - 0.5], [front - 0.28, y + 1.12, z + 0.5], [front - 0.28, y + 2.55, z + 0.5], [front - 0.28, y + 2.55, z - 0.5]], [1, 1], PART.curtain);
    chimneyStack(add, x + 2, ridge - 1.4, z + 1.2);
  },
  waterTank(add, x, y, z) {
    for (const [dx, dz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) add(mast(2.4, 0.11, dx * 0.06, x + dx, y, z + dz), PART.metal, 0.8);
    add(cylinder(1.45, 2.6, x, y + 2.2, z, 1.35), PART.rebar);
    add(cylinder(1.6, 1, x, y + 4.8, z, 0.1), PART.metal, 0.8);
  },
  plant(add, x, y, z) {
    for (let i = 0; i < 3; i++) add(cylinder(0.75, 1.5, x + 0.3, y, z - 1.9 + i * 1.9), PART.metal, 0.85);
    add(new THREE.CapsuleGeometry(0.42, 4.6, 3, 8).rotateX(Math.PI / 2).translate(x - 1.2, y + 0.6, z), PART.metal, 0.75);
    add(new THREE.TorusGeometry(0.8, 0.3, 6, 10, Math.PI).translate(x - 1.2, y + 0.4, z + 2.4), PART.metal, 0.8);
  },
  /** Two rows of slanted roof windows. */
  skylights(add, x, y, z) {
    for (const row of [-2.6, 2.6]) {
      const shed = new THREE.CylinderGeometry(2.4, 2.4, 12, 3, 1).rotateX(Math.PI / 2).scale(1, 0.62, 1).translate(x + row, y + 0.7, z);
      add(shed, PART.metal, 0.9);
      add(new THREE.PlaneGeometry(11.4, 1.8).rotateX(-0.72).rotateY(-Math.PI / 2).translate(x + row - 1.12, y + 1.28, z), PART.curtain);
    }
  },
  chimney(add, x, y, z) {
    add(cylinder(1.5, 15, x, y, z, 1.05, 14), PART.masonry);
    add(cylinder(1.3, 0.9, x, y + 14.4, z, 1.35, 14), PART.trim);
    add(cylinder(1.8, 1.2, x, y, z, 1.7, 14), PART.trim);
  },
  antenna(add, x, y, z) {
    add(mast(10, 0.16, 0.13, x, y, z), PART.metal);
    for (let i = 0; i < 4; i++) add(mast(1.9 - i * 0.3, 0.05, 1.5, x - 0.9 - i * 0.13, y + 5 + i * 1.2, z), PART.metal);
    add(new THREE.SphereGeometry(0.9, 9, 4, 0, Math.PI * 2, 0, 1.1).rotateZ(1.2).translate(x + 1.4, y + 1.2, z + 1), PART.trim);
  },
  spire(add, x, y, z) {
    add(cylinder(3.2, 4.5, x, y, z, 1.9, 8), PART.trim);
    add(cylinder(1.9, 6, x, y + 4.5, z, 0.8, 8), PART.metal);
    add(mast(17, 0.55, 0.05, x, y + 10, z), PART.metal);
  },
  /** Ring of tall petals, some snapped off; the tower's signature. */
  crown(add, x, y, z) {
    add(new THREE.TorusGeometry(8, 0.9, 6, 24).rotateX(Math.PI / 2).translate(x, y + 2, z), PART.trim);
    for (let i = 0; i < 12; i++) {
      if (i === 2 || i === 7) continue;
      const height = i === 3 || i === 8 ? 9 : 23 + (i % 3) * 2;
      const petal = new THREE.ConeGeometry(2.3, height, 4, 5).scale(1, 1, 0.3).translate(0, height / 2, 0);
      const { position } = petal.attributes;
      for (let v = 0; v < position.count; v++) position.setZ(v, position.getZ(v) + 4.5 * Math.sin((position.getY(v) / 26) * Math.PI) + 1);
      petal.computeVertexNormals();
      add(petal.translate(0, 0, 7.4).rotateY((i / 12) * Math.PI * 2).translate(x, y + 1, z), PART.trim);
    }
    add(mast(34, 0.7, 0.07, x, y, z), PART.metal);
  },
  dome(add, x, y, z) {
    add(cylinder(3.4, 1.6, x, y, z, 3.3, 14), PART.trim);
    add(new THREE.SphereGeometry(3.2, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.15, 1).translate(x, y + 1.6, z), PART.metal);
    add(cylinder(0.5, 2, x, y + 5.2, z, 0.2, 7), PART.trim);
  },
};

/** Adds rooftop pieces { kind, at: [x, z], ...size } standing at height y wherever the roof survived. */
export function addRoofscape(surface, pieces, y, field) {
  const add = (geometry, part, shade) => surface.addGeometry(geometry, part, shade);
  for (const { kind, at: [x, z], ...size } of pieces) if (field(x, y, z) > 1.5) PIECES[kind](add, x, y, z, size, surface);
}
