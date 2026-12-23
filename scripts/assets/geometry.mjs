import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);

const NORMAL_WEIGHT = 0.3;
const UV_WEIGHT = 3;
/** How far a careful simplification may miss its target before seams and creases may be sacrificed. */
const PATIENCE = 1.4;

/** One geometry from several: { indices, position, normal, uv } as typed arrays. */
export function merge(parts) {
  const join = (key) => {
    const joined = new Float32Array(parts.reduce((total, part) => total + part[key].length, 0));
    let offset = 0;
    for (const part of parts) {
      joined.set(part[key], offset);
      offset += part[key].length;
    }
    return joined;
  };
  const indices = [];
  let first = 0;
  for (const part of parts) {
    for (const index of part.indices) indices.push(index + first);
    first += part.position.length / 3;
  }
  return { indices: Uint32Array.from(indices), position: join('position'), normal: join('normal'), uv: join('uv') };
}

/** Applies a 4 x 4 matrix in column order to points or, without its translation, to directions. */
export function transform(array, matrix, isDirection) {
  const moved = new Float32Array(array.length);
  for (let i = 0; i < array.length; i += 3) {
    for (let row = 0; row < 3; row++) {
      moved[i + row] = matrix[row] * array[i] + matrix[row + 4] * array[i + 1] + matrix[row + 8] * array[i + 2] + (isDirection ? 0 : matrix[row + 12]);
    }
  }
  return moved;
}

/** Smooth normals for a geometry that has none; vertices that are not shared keep an edge sharp. */
export function withNormals({ position, uv, indices }) {
  const normal = new Float32Array(position.length);
  const edge = (from, to) => [0, 1, 2].map((axis) => position[to * 3 + axis] - position[from * 3 + axis]);
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = indices.slice(i, i + 3);
    const [p, q] = [edge(a, b), edge(a, c)];
    const face = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    for (const corner of [a, b, c]) face.forEach((value, axis) => { normal[corner * 3 + axis] += value; });
  }
  for (let i = 0; i < normal.length; i += 3) {
    const length = Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1;
    for (let axis = 0; axis < 3; axis++) normal[i + axis] /= length;
  }
  return { position: Float32Array.from(position), normal, uv: Float32Array.from(uv), indices: Uint32Array.from(indices) };
}

export function bounds({ position }) {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i++) {
    low[i % 3] = Math.min(low[i % 3], position[i]);
    high[i % 3] = Math.max(high[i % 3], position[i]);
  }
  return { low, high, size: high.map((value, axis) => value - low[axis]) };
}

/** Turns a geometry about the vertical and moves its pivot: 'base' is the centre of the base, 'back' the same at the rear, for walls. */
export function place(geometry, { turn = 0, pivot = 'base', scale = 1 }) {
  const { position, normal } = geometry;
  const [sine, cosine] = [Math.sin(turn), Math.cos(turn)];
  for (const array of [position, normal]) {
    for (let i = 0; i < array.length; i += 3) {
      const [x, z] = [array[i], array[i + 2]];
      array[i] = x * cosine + z * sine;
      array[i + 2] = z * cosine - x * sine;
    }
  }
  const { low, high } = bounds(geometry);
  const centre = low.map((value, axis) => (value + high[axis]) / 2);
  if (pivot !== 'middle') centre[1] = low[1];
  if (pivot === 'back') centre[2] = low[2];
  for (let i = 0; i < position.length; i++) position[i] = (position[i] - centre[i % 3]) * scale;
  return geometry;
}

/** Keeps only the vertices in use, ordered for the GPU's caches. */
function compact({ indices, position, normal, uv }) {
  const ordered = Uint32Array.from(indices);
  const [remap, count] = MeshoptEncoder.reorderMesh(ordered, true, false);
  const pick = (source, width) => {
    const picked = new Float32Array(count * width);
    remap.forEach((to, from) => {
      if (to < count) picked.set(source.subarray(from * width, (from + 1) * width), to * width);
    });
    return picked;
  };
  return { indices: ordered, position: pick(position, 3), normal: pick(normal, 3), uv: pick(uv, 2) };
}

/** Simplifies to about `triangles`, keeping outline, creases and texture layout as well as that allows. */
export function simplify(geometry, triangles) {
  const { indices, position, normal, uv } = geometry;
  if (indices.length / 3 <= triangles) return compact(geometry);
  const attributes = new Float32Array((position.length / 3) * 5);
  for (let i = 0; i < position.length / 3; i++) {
    attributes.set(normal.subarray(i * 3, i * 3 + 3), i * 5);
    attributes.set(uv.subarray(i * 2, i * 2 + 2), i * 5 + 3);
  }
  const weights = [NORMAL_WEIGHT, NORMAL_WEIGHT, NORMAL_WEIGHT, UV_WEIGHT, UV_WEIGHT];
  const reduce = (flags) => MeshoptSimplifier.simplifyWithAttributes(indices, position, 3, attributes, 5, weights, null, triangles * 3, 1, flags)[0];
  const careful = reduce(['Prune']);
  const isEnough = careful.length > 0 && careful.length / 3 <= triangles * PATIENCE;
  return compact({ ...geometry, indices: isEnough ? careful : reduce(['Prune', 'Permissive']) });
}
