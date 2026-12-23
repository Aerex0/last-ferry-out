import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Smooth function through [z, value] keys sorted by z. */
export function curve(keys) {
  const slope = (i) => {
    const [z0, v0] = keys[Math.max(0, i - 1)];
    const [z1, v1] = keys[Math.min(keys.length - 1, i + 1)];
    return (v1 - v0) / (z1 - z0);
  };
  return (z) => {
    let i = 0;
    while (i < keys.length - 2 && z > keys[i + 1][0]) i++;
    const [z0, v0] = keys[i];
    const [z1, v1] = keys[i + 1];
    const span = z1 - z0;
    const t = THREE.MathUtils.clamp((z - z0) / span, 0, 1);
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * v0 +
      (t3 - 2 * t2 + t) * span * slope(i) +
      (-2 * t3 + 3 * t2) * v1 +
      (t3 - t2) * span * slope(i + 1)
    );
  };
}

export function indexedGeometry(positions, indices) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Skins rings of [x, y, z] points (equal length, ordered counter-clockwise seen from +z, rings by rising z).
 * materialAt(ringIndex, pointIndex) names the bucket each quad goes to; returns { name: geometry }.
 * Buckets share vertices, so shading stays continuous across material seams.
 */
export function loft(rings, materialAt) {
  const width = rings[0].length;
  const positions = rings.flat(2);
  const buckets = {};
  const all = [];
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < width - 1; j++) {
      const a = i * width + j;
      const quad = [a, a + 1, a + width, a + 1, a + width + 1, a + width];
      (buckets[materialAt(i, j)] ??= []).push(...quad);
      all.push(...quad);
    }
  }
  const smooth = indexedGeometry(positions, all);
  return Object.fromEntries(
    Object.entries(buckets).map(([name, indices]) => {
      const geometry = smooth.clone();
      geometry.setIndex(indices);
      return [name, geometry];
    }),
  );
}

/** Closes a ring with a triangle fan facing +z, or -z when reversed. */
export function cap(ring, reversed = false) {
  const centre = ring.reduce((sum, point) => sum.map((v, i) => v + point[i] / ring.length), [0, 0, 0]);
  const positions = [...centre, ...ring.flat()];
  const indices = [];
  for (let j = 0; j < ring.length; j++) {
    const a = j + 1;
    const b = ((j + 1) % ring.length) + 1;
    indices.push(0, reversed ? b : a, reversed ? a : b);
  }
  return indexedGeometry(positions, indices);
}

/** Constant-thickness prism: a [z, y] outline extruded along x. */
export function prism(outline, width, x = 0) {
  const shape = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(-z, y)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geometry.rotateY(Math.PI / 2);
  geometry.translate(x - width / 2, 0, 0);
  return geometry;
}

export function box(width, height, depth, x, y, z) {
  return new THREE.BoxGeometry(width, height, depth).translate(x, y, z);
}

export function merge(geometries) {
  const flat = geometries.map((geometry) => {
    const copy = geometry.index ? geometry.toNonIndexed() : geometry;
    copy.deleteAttribute('uv');
    copy.clearGroups();
    return copy;
  });
  return mergeGeometries(flat);
}
