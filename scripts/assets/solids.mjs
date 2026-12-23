import { withNormals } from './geometry.mjs';

/** Corners of each face of a box seen from outside, anticlockwise from the lower left: which end of every axis they are at. */
const FACES = [
  { axis: 0, sign: 1, corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { axis: 0, sign: -1, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { axis: 1, sign: 1, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { axis: 1, sign: -1, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { axis: 2, sign: 1, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { axis: 2, sign: -1, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

/** Box between two corners. project(point, face) gives the texture coordinates; `sides` such as 'x+z-' keeps only those faces. */
export function box(low, high, project, sides) {
  const solid = { position: [], uv: [], indices: [] };
  for (const face of FACES) {
    if (sides && !sides.includes(`${'xyz'[face.axis]}${face.sign > 0 ? '+' : '-'}`)) continue;
    const first = solid.position.length / 3;
    for (const corner of face.corners) {
      const point = corner.map((end, axis) => (end ? high[axis] : low[axis]));
      solid.position.push(...point);
      solid.uv.push(...project(point, face));
    }
    solid.indices.push(...[0, 1, 2, 0, 2, 3].map((corner) => first + corner));
  }
  return withNormals(solid);
}

/** Upright round bar without ends. */
export function rod([x, y, z], radius, height, sides, project) {
  const solid = { position: [], uv: [], indices: [] };
  for (let i = 0; i <= sides; i++) {
    const angle = (i / sides) * Math.PI * 2;
    for (const end of [0, 1]) {
      const point = [x + Math.sin(angle) * radius, y + end * height, z + Math.cos(angle) * radius];
      solid.position.push(...point);
      solid.uv.push(...project(point, i / sides));
    }
    if (i > 0) solid.indices.push(...[-2, 0, -1, -1, 0, 1].map((step) => i * 2 + step));
  }
  return withNormals(solid);
}
