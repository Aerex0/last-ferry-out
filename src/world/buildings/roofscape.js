import * as THREE from 'three';
import { PART } from './surface.js';

const cylinder = (radius, height, x, y, z, top = radius, sides = 12) =>
  new THREE.CylinderGeometry(top, radius, height, sides).translate(x, y + height / 2, z);

const mast = (length, thickness, lean, x, y, z) =>
  new THREE.CylinderGeometry(thickness * 0.4, thickness, length, 5).translate(0, length / 2, 0).rotateZ(lean).translate(x, y, z);

const PIECES = {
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

/** Adds rooftop pieces { kind, at: [x, z] } standing at height y wherever the roof survived. */
export function addRoofscape(surface, pieces, y, field) {
  const add = (geometry, part, shade) => surface.addGeometry(geometry, part, shade);
  for (const { kind, at: [x, z] } of pieces) if (field(x, y, z) > 1.5) PIECES[kind](add, x, y, z);
}
