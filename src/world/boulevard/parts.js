import * as THREE from 'three';
import { box, paint } from '../geometry.js';

export const bothSides = (build) => [-1, 1].flatMap(build);

/** What `build` makes for each number from 0 on, as one list of parts. */
export const repeat = (count, build) => Array.from({ length: count }, (_, i) => build(i)).flat();

/** A straight beam with a square section from one point to another. */
export function beam(from, to, thickness, look) {
  const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
  const solid = new THREE.BoxGeometry(thickness, thickness, a.distanceTo(b)).lookAt(b.clone().sub(a));
  return paint(solid.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), look);
}

/** A round body turned out of [radius, height] pairs from the ground up. */
export const turned = (profile, sides, look) => paint(new THREE.LatheGeometry(profile.map(([radius, height]) => new THREE.Vector2(radius, height)), sides), look);

/** A flat board cut along [across, up] points; it faces +z and is `depth` thick behind that. */
export const board = (points, depth, look) =>
  paint(new THREE.ExtrudeGeometry(new THREE.Shape(points.map((point) => new THREE.Vector2(...point))), { depth, bevelEnabled: false }).translate(0, 0, -depth), look);

/** The iron frame that holds big letters up, `width` metres wide around x 0; it stands on y 0 behind z 0. */
export const letterFrame = (width, height, look) => {
  const count = Math.round(width / 3.4);
  const at = (i) => (i / count - 0.5) * width;
  return [
    ...[0.32, 0.66, 0.98].map((share) => box(width + 0.6, 0.1, 0.1, 0, height * share, -0.5, look)),
    ...repeat(count + 1, (i) => [beam([at(i), 0, -0.5], [at(i), height, -0.5], 0.14, look), beam([at(i), height * 0.77, -0.5], [at(i), 0, -2.4], 0.08, look)]),
  ];
};

const matrix = new THREE.Matrix4();
const rotation = new THREE.Quaternion();
const euler = new THREE.Euler(0, 0, 0, 'YXZ');

/**
 * Copies of one painted shape in a single geometry, much faster than merging: `places` are
 * { x, y, z, yaw, pitch, roll, size }. Give mirrored shapes their own geometry.
 */
export function copiesOf(shape, places) {
  const { count } = shape.attributes.position;
  const result = new THREE.BufferGeometry();
  for (const [name, { array, itemSize }] of Object.entries(shape.attributes)) {
    const all = new Float32Array(count * itemSize * places.length);
    places.forEach((_, i) => all.set(array, i * array.length));
    result.setAttribute(name, new THREE.BufferAttribute(all, itemSize));
  }
  const { position, normal } = result.attributes;
  const point = new THREE.Vector3();
  places.forEach(({ x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0, size = 1 }, i) => {
    rotation.setFromEuler(euler.set(pitch, yaw, roll));
    matrix.compose(new THREE.Vector3(x, y, z), rotation, new THREE.Vector3(size, size, size));
    for (let v = i * count; v < (i + 1) * count; v++) {
      point.fromBufferAttribute(position, v).applyMatrix4(matrix);
      position.setXYZ(v, point.x, point.y, point.z);
      point.fromBufferAttribute(normal, v).applyQuaternion(rotation);
      normal.setXYZ(v, point.x, point.y, point.z);
    }
  });
  return result;
}

/** Spares the pool the slow search for shared corners in a shape that has hardly any. */
export function ready(geometry) {
  const { count } = geometry.attributes.position;
  const index = new Uint32Array(count);
  for (let i = 0; i < count; i++) index[i] = i;
  return geometry.setIndex(new THREE.BufferAttribute(index, 1));
}
