import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { paint } from './geometry.js';

/** Angular broken stone: the hull of jittered points inside a size [x, y, z] ellipsoid. */
export function fracturedStone(random, [x, y, z], points = 12) {
  const flatten = (value) => Math.sign(value) * Math.abs(value) ** 0.7;
  const cloud = Array.from({ length: points }, () => {
    const direction = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
    const reach = 0.42 + random() * 0.16;
    return new THREE.Vector3(flatten(direction.x) * x * reach, flatten(direction.y) * y * reach, flatten(direction.z) * z * reach);
  });
  return new ConvexGeometry(cloud);
}

/** Positive when the triangles wind outward. */
const signedVolume = (points, index) => {
  let volume = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = [points[index[i]], points[index[i + 1]], points[index[i + 2]]];
    volume += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  return volume;
};

/** Skin over closed rings of [x, y, z] points, all the same length. Smooth normals, capped ends, one colour per face. */
export function loft(rings, colourAt) {
  const sides = rings[0].length;
  const index = [];
  for (let ring = 0; ring < rings.length - 1; ring++) {
    for (let side = 0; side < sides; side++) {
      const a = ring * sides + side;
      const b = ring * sides + ((side + 1) % sides);
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const last = (rings.length - 1) * sides;
  for (let side = 1; side < sides - 1; side++) index.push(0, side + 1, side, last, last + side, last + side + 1);
  if (signedVolume(rings.flat(1), index) < 0) index.reverse();
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.Float32BufferAttribute(rings.flat(2), 3));
  skin.setIndex(index);
  skin.computeVertexNormals();
  const painted = paint(skin, '#ffffff');
  const { position, color } = painted.attributes;
  const shade = new THREE.Color();
  // Six vertices make one quad of the skin, so colour borders follow panel lines instead of zigzagging.
  for (let i = 0; i < position.count; i += 6) {
    const size = Math.min(6, position.count - i);
    const centre = [0, 1, 2].map((axis) => Array.from({ length: size }, (_, v) => position.getComponent(i + v, axis)).reduce((sum, value) => sum + value) / size);
    shade.set(colourAt(centre));
    for (let v = 0; v < size; v++) shade.toArray(color.array, (i + v) * 3);
  }
  return painted;
}

/** Ring of a rounded-box cross-section at depth z; `square` 2 is an ellipse, 6 nearly a box. */
export function roundedRing(z, halfWidth, low, high, square, sides = 14) {
  const middle = (low + high) / 2;
  const half = (high - low) / 2;
  const curve = (value) => Math.sign(value) * Math.abs(value) ** (2 / square);
  return Array.from({ length: sides }, (_, i) => {
    const angle = ((i + 0.5) / sides) * Math.PI * 2;
    return [curve(Math.cos(angle)) * halfWidth, middle + curve(Math.sin(angle)) * half, z];
  });
}

/** Pushes vertices along a smooth wobble so sheet metal and masonry lose their straight lines. */
export function dent(geometry, amount, seed) {
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const push = Math.sin(x * 2.3 + seed) * Math.cos(z * 1.7 + seed * 2) + 0.6 * Math.sin(z * 4.1 + y * 3.3 + seed);
    position.setXYZ(i, x + push * amount, y + push * amount * 0.5, z + push * amount * 0.6);
  }
  return geometry;
}

/** Round bar bent through the given points. */
export function pipe(points, radius, hex, { sides = 7, steps = 12, glow = 0 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  return paint(new THREE.TubeGeometry(curve, steps, radius, sides), hex, glow);
}

/** Weathered heap: radial grid with lumpy relief. */
export function heap(radiusX, height, radiusZ, seed, hex) {
  const rings = 6;
  const sides = 14;
  const bump = (x, z) => 0.5 * Math.sin(x * 2.1 + seed) * Math.cos(z * 1.7 - seed) + 0.32 * Math.sin(x * 4.7 + z * 3.9 + seed * 3) + 0.18 * Math.sin(z * 8.3 - x * 7.1);
  const position = [0, height, 0];
  for (let ring = 1; ring <= rings; ring++) {
    const reach = ring / rings;
    for (let side = 0; side < sides; side++) {
      const angle = (side / sides) * Math.PI * 2 + ring * 0.2;
      const spread = reach * (0.86 + 0.22 * Math.sin(angle * 3 + seed) + 0.1 * Math.sin(angle * 7 + seed * 2));
      const [x, z] = [Math.cos(angle) * spread * radiusX, Math.sin(angle) * spread * radiusZ];
      const relief = bump(x, z) * height * 0.34 * Math.sin(reach * Math.PI);
      position.push(x, ring === rings ? -0.1 : Math.max(0.02, height * (1 - reach) ** 1.25 + relief), z);
    }
  }
  const index = [];
  for (let side = 0; side < sides; side++) index.push(0, 1 + ((side + 1) % sides), 1 + side);
  for (let ring = 0; ring < rings - 1; ring++) {
    for (let side = 0; side < sides; side++) {
      const a = 1 + ring * sides + side;
      const b = 1 + ring * sides + ((side + 1) % sides);
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return paint(geometry, hex);
}
