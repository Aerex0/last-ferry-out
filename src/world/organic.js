import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { cover, paint } from './geometry.js';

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

/** Skin over closed rings of [x, y, z] points, all the same length. Smooth normals, capped ends, one look per face: `lookAt(centre)`. */
export function loft(rings, lookAt) {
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
  // Each end is closed with strips from one half of the ring to the other, so that a look can follow them.
  for (let side = 0; side < sides / 2 - 1; side++) {
    const [a, b, c, d] = [side, side + 1, sides - 2 - side, sides - 1 - side];
    index.push(a, c, b, a, d, c);
  }
  for (let side = 0; side < sides / 2 - 1; side++) {
    const [a, b, c, d] = [side, side + 1, sides - 2 - side, sides - 1 - side].map((corner) => last + corner);
    index.push(a, b, c, a, c, d);
  }
  if (signedVolume(rings.flat(1), index) < 0) index.reverse();
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.Float32BufferAttribute(rings.flat(2), 3));
  skin.setIndex(index);
  skin.computeVertexNormals();
  const painted = paint(skin, '#ffffff');
  const { position } = painted.attributes;
  // Six vertices make one quad of the skin, so borders between looks follow panel lines instead of zigzagging.
  for (let i = 0; i < position.count; i += 6) {
    const size = Math.min(6, position.count - i);
    const centre = [0, 1, 2].map((axis) => Array.from({ length: size }, (_, v) => position.getComponent(i + v, axis)).reduce((sum, value) => sum + value) / size);
    cover(painted.attributes, i, i + size, lookAt(centre));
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

/** Turned iron post out of [radius, height] pairs from the ground up. */
export const ironPost = (profile, sides = 11) => new THREE.LatheGeometry(profile.map(([radius, height]) => new THREE.Vector2(radius, height)), sides);

/** Round bar bent through the given points. */
export function pipe(points, radius, hex, { sides = 7, steps = 12, glow = 0 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  return paint(new THREE.TubeGeometry(curve, steps, radius, sides), hex, glow);
}

/** Rows of numbers with `steps` smooth rows from each one to the next. */
export function refine(rows, steps) {
  const spline = (before, from, to, after, t) =>
    from + 0.5 * t * (to - before + t * (2 * before - 5 * from + 4 * to - after + t * (3 * (from - to) + after - before)));
  const last = rows.length - 1;
  return rows.flatMap((row, i) => (i === last ? [row] : Array.from({ length: steps }, (_, step) =>
    row.map((value, k) => spline(rows[Math.max(0, i - 1)][k], value, rows[i + 1][k], rows[Math.min(last, i + 2)][k], step / steps)))));
}
