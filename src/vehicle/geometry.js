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

export function indexedGeometry(positions, indices, uvs) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (uvs) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Skins rings of [x, y, z] points (equal length, ordered counter-clockwise seen from +z, rings by rising z).
 * uvAt(ringIndex, pointIndex) returns [u, v] when the surface is textured.
 */
export function loft(rings, uvAt) {
  const width = rings[0].length;
  const indices = [];
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < width - 1; j++) {
      const a = i * width + j;
      indices.push(a, a + 1, a + width, a + 1, a + width + 1, a + width);
    }
  }
  const uvs = uvAt && rings.flatMap((ring, i) => ring.flatMap((_, j) => uvAt(i, j)));
  return indexedGeometry(rings.flat(2), indices, uvs);
}

/** Closes a ring with a triangle fan facing +z, or -z when reversed. */
export function cap(ring, reversed = false) {
  const centre = ring.reduce((sum, point) => sum.map((v, i) => v + point[i] / ring.length), [0, 0, 0]);
  const indices = [];
  for (let j = 0; j < ring.length; j++) {
    const a = j + 1;
    const b = ((j + 1) % ring.length) + 1;
    indices.push(0, reversed ? b : a, reversed ? a : b);
  }
  return indexedGeometry([...centre, ...ring.flat()], indices);
}

function extrude(points, depth, bevel) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const options = { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelSegments: 1 };
  Object.assign(options, { bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel });
  return new THREE.ExtrudeGeometry(shape, options).translate(0, 0, bevel);
}

/** A [z, y] outline extruded along x, centred on x. */
export const prism = (outline, width, x = 0, bevel = 0) =>
  extrude(outline.map(([z, y]) => [-z, y]), width, bevel).rotateY(Math.PI / 2).translate(x - width / 2, 0, 0);

/** An [x, z] outline extruded upwards from y. */
export const plate = (outline, thickness, y, bevel = 0) =>
  extrude(outline.map(([x, z]) => [x, -z]), thickness, bevel).rotateX(-Math.PI / 2).translate(0, y, 0);

/** An [x, y] outline extruded towards +z from z. */
export const facePlate = (outline, thickness, z = 0, bevel = 0) => extrude(outline, thickness, bevel).translate(0, 0, z);

export const box = (width, height, depth, x, y, z) => new THREE.BoxGeometry(width, height, depth).translate(x, y, z);

/** Moves every vertex with move(vertex) and refreshes the normals. */
export function reshape(geometry, move) {
  const position = geometry.getAttribute('position');
  const vertex = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    move(vertex.fromBufferAttribute(position, i));
    position.setXYZ(i, vertex.x, vertex.y, vertex.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** The geometry and its mirror image in the x = 0 plane. */
export function bothSides(geometry) {
  const mirrored = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  for (const attribute of Object.values(mirrored.attributes)) {
    const { array, itemSize } = attribute;
    for (let i = 0; i < array.length; i += itemSize * 3) {
      for (let k = 0; k < itemSize; k++) {
        [array[i + itemSize + k], array[i + itemSize * 2 + k]] = [array[i + itemSize * 2 + k], array[i + itemSize + k]];
      }
    }
  }
  for (const name of ['position', 'normal']) {
    const { array } = mirrored.getAttribute(name);
    for (let i = 0; i < array.length; i += 3) array[i] *= -1;
  }
  return [geometry, mirrored];
}

/** Splits each edge of a 2D path into short steps so it can follow a curved surface. */
export function densify(points, closed = false) {
  const steps = 10;
  const ends = closed ? [...points, points[0]] : points;
  const dense = [ends[0]];
  for (let i = 1; i < ends.length; i++) {
    for (let k = 1; k <= steps; k++) {
      dense.push([0, 1].map((axis) => ends[i - 1][axis] + ((ends[i][axis] - ends[i - 1][axis]) * k) / steps));
    }
  }
  return dense;
}

function fill(geometry, name, itemSize, valueAt) {
  const { count } = geometry.getAttribute('position');
  const values = Array.from({ length: count }, (_, i) => valueAt(i)).flat();
  geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, itemSize));
  return geometry;
}

export const withUv = (geometry, uv) => fill(geometry, 'uv', 2, () => uv);

export function withColor(geometry, hex) {
  const colour = new THREE.Color(hex).toArray();
  return fill(geometry, 'color', 3, () => colour);
}

export const withChannel = (geometry, channel) => fill(geometry, 'channel', 1, () => channel);

/** Texture coordinates in metres, projected along each face's dominant axis. */
export function withBoxUv(geometry) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = flat.getAttribute('position');
  const normal = flat.getAttribute('normal');
  return fill(flat, 'uv', 2, (i) => {
    const first = i - (i % 3);
    const [nx, ny, nz] = [0, 1, 2].map((axis) =>
      Math.abs(normal.getComponent(first, axis) + normal.getComponent(first + 1, axis) + normal.getComponent(first + 2, axis)),
    );
    if (ny >= nx && ny >= nz) return [position.getX(i), position.getZ(i)];
    return nx >= nz ? [position.getZ(i), position.getY(i)] : [position.getX(i), position.getY(i)];
  });
}

/** Merges geometries, keeping position, normal and the extra attributes named. */
export function merge(geometries, extras = []) {
  const kept = new Set(['position', 'normal', ...extras]);
  const flat = geometries.map((geometry) => {
    const copy = geometry.index ? geometry.toNonIndexed() : geometry;
    for (const name of Object.keys(copy.attributes)) if (!kept.has(name)) copy.deleteAttribute(name);
    copy.clearGroups();
    return copy;
  });
  return mergeGeometries(flat);
}
