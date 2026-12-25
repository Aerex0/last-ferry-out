import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRandom, lerp } from '../core/math.js';
import { lookOf } from './materials.js';

const vertex = new THREE.Vector3();
const euler = new THREE.Euler();
const matrix = new THREE.Matrix4();
const axisX = new THREE.Vector3(1, 0, 0);
const corner = new THREE.Vector3();
const edge = new THREE.Vector3();
const facing = new THREE.Vector3();

/** The two directions that a photo runs along on a face turned to x, y or z. */
const ACROSS = [[2, 1], [0, 2], [0, 1]];
/** Where the first board of the photographed planks has its middle, and how wide each one is, in metres. */
const BOARD = { middle: 0.228, width: 0.218 };
let piecesMade = 0;

/** The axis that most of the triangles from vertex `from` to `to` face. */
function facedAxis(position, from, to) {
  facing.set(0, 0, 0);
  for (let i = from; i + 2 < to; i += 3) {
    corner.fromBufferAttribute(position, i);
    edge.fromBufferAttribute(position, i + 1).sub(corner);
    facing.add(edge.cross(vertex.fromBufferAttribute(position, i + 2).sub(corner)));
  }
  const [x, y, z] = facing.toArray().map(Math.abs);
  if (y >= x && y >= z) return 1;
  return x > z ? 0 : 2;
}

/** Lays photos on a piece in real metres, each piece showing another part of them and wood following its longest side. */
function createWrap(geometry) {
  geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new THREE.Vector3()).toArray();
  const middle = geometry.boundingBox.getCenter(new THREE.Vector3()).toArray();
  const longest = size.indexOf(Math.max(...size));
  const number = piecesMade++;
  const shift = [(number * 0.618) % 1, (number * 0.755) % 1];
  return (axis, { metres, grain }) => {
    const [across, along] = grain && ACROSS[axis][0] === longest ? [...ACROSS[axis]].reverse() : ACROSS[axis];
    const isBoard = grain && size[across] < BOARD.width;
    const start = isBoard ? BOARD.middle + (number % 9) * BOARD.width - middle[across] : shift[0] * metres[0];
    return { across, along, start, metres, shift: shift[1] };
  };
}

/**
 * Covers a geometry with a surface. `surface` is a name, or a function that returns one for the centre of a patch:
 * a triangle, or both halves of a quad so that borders between surfaces run straight.
 */
export function made(geometry, surface, patch = 3) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  for (const name of Object.keys(flat.attributes)) if (name !== 'position' && name !== 'normal') flat.deleteAttribute(name);
  const { position } = flat.attributes;
  const colors = new Float32Array(position.count * 3);
  const photos = new Float32Array(position.count * 3);
  const skins = new Float32Array(position.count * 4);
  const wrap = createWrap(flat);
  for (let i = 0; i < position.count; i += patch) {
    const end = Math.min(i + patch, position.count);
    const look = lookOf(typeof surface === 'function' ? surface(centreOf(position, i, end)) : surface);
    const { across, along, start, metres, shift } = wrap(facedAxis(position, i, end), look);
    for (let k = i; k < end; k++) {
      colors.set(look.over, k * 3);
      photos[k * 3] = (position.getComponent(k, across) + start) / metres[0];
      photos[k * 3 + 1] = position.getComponent(k, along) / metres[1] + shift;
      photos[k * 3 + 2] = look.layer;
      skins.set(look.skin, k * 4);
    }
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  flat.setAttribute('photo', new THREE.BufferAttribute(photos, 3));
  flat.setAttribute('skin', new THREE.BufferAttribute(skins, 4));
  flat.clearGroups();
  return flat;
}

function centreOf(position, from, to) {
  const centre = [0, 0, 0];
  for (let i = from; i < to; i++) {
    for (let axis = 0; axis < 3; axis++) centre[axis] += position.getComponent(i, axis) / (to - from);
  }
  return centre;
}

export const join = (...parts) => mergeGeometries(parts.flat(Infinity));

/** Turns, then moves a finished shape. */
export function placed(geometry, [x, y, z], [turnX = 0, turnY = 0, turnZ = 0] = []) {
  return geometry.applyMatrix4(matrix.makeRotationFromEuler(euler.set(turnX, turnY, turnZ)).setPosition(x, y, z));
}

export const box = (surface, [width, height, depth], at = [0, 0, 0], turn = []) =>
  placed(made(new THREE.BoxGeometry(width, height, depth), surface), at, turn);

/** Round bar or tube bent through the given points. */
export function bar(surface, points, radius, sides = 6) {
  const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  return made(new THREE.TubeGeometry(curve, points.length === 2 ? 1 : (points.length - 1) * 4, radius, sides), surface);
}

/** Smooth sheet through rows of [x, y, z] points, all the same length. */
export function sheet(surface, rows, { dents = 0, seed = 1 } = {}) {
  const width = rows[0].length;
  const index = [];
  for (let row = 0; row < rows.length - 1; row++) {
    for (let i = 0; i < width - 1; i++) {
      const a = row * width + i;
      index.push(a, a + 1, a + width, a + 1, a + width + 1, a + width);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return made(dents > 0 ? roughen(geometry, dents, 0.55, seed) : geometry, surface, 6);
}

/** Flat face spanning a closed outline of [x, y, z] points, counter-clockwise seen from its front. */
export function face(surface, outline) {
  const middle = [0, 1, 2].map((axis) => outline.reduce((sum, point) => sum + point[axis], 0) / outline.length);
  const points = outline.flatMap((point, i) => [middle, point, outline[(i + 1) % outline.length]]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  geometry.computeVertexNormals();
  return made(geometry, surface, points.length);
}

/** Closed outline of [across, up] points drawn out along x, centred. */
export function profile(surface, outline, length, bevel = 0) {
  const shape = new THREE.Shape(outline.map(([across, up]) => new THREE.Vector2(across, up)));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: length - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 1,
    steps: Math.max(1, Math.round(length / 0.3)),
  });
  return made(geometry.translate(0, 0, bevel - length / 2).rotateY(Math.PI / 2), surface);
}

const lattice = (x, y, z, seed) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19) * 43758.5453;
  return n - Math.floor(n);
};

/** Smooth -1..1 noise in space. */
function noise(x, y, z, seed) {
  const [cx, cy, cz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [fx, fy, fz] = [x - cx, y - cy, z - cz].map((f) => f * f * (3 - 2 * f));
  const edge = (dy, dz) => lerp(lattice(cx, cy + dy, cz + dz, seed), lattice(cx + 1, cy + dy, cz + dz, seed), fx);
  return lerp(lerp(edge(0, 0), edge(1, 0), fy), lerp(edge(0, 1), edge(1, 1), fy), fz) * 2 - 1;
}

/** Moves every vertex by noise of its own place, so neighbouring faces stay joined. */
export function roughen(geometry, amount, grain, seed) {
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i);
    const [x, y, z] = [vertex.x / grain, vertex.y / grain, vertex.z / grain];
    position.setXYZ(
      i,
      vertex.x + noise(x, y, z, seed) * amount,
      vertex.y + noise(x, y, z, seed + 1) * amount,
      vertex.z + noise(x, y, z, seed + 2) * amount,
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}

const splitTo = (geometry, edge) => new TessellateModifier(edge, 5).modify(geometry);

function hull(seed, [width, height, depth], points) {
  const random = createRandom(seed);
  const cloud = Array.from({ length: points }, () => {
    vertex.set(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
    const reach = (0.4 + random() * 0.14) / Math.max(Math.abs(vertex.x), Math.abs(vertex.y), Math.abs(vertex.z)) ** 0.6;
    return new THREE.Vector3(vertex.x * width * reach, vertex.y * height * reach, vertex.z * depth * reach);
  });
  return new ConvexGeometry(cloud);
}

/** Angular broken stone within a [width, height, depth] box. */
export const stone = (surface, seed, size, points = 14) => made(hull(seed, size, points), surface);

/** A stone large enough to show its torn faces. */
export function boulder(surface, seed, size, { edge = 0.24, relief = 0.07, points = 22 } = {}) {
  const skin = splitTo(hull(seed, size, points), edge);
  roughen(skin, relief, 0.4, seed);
  return made(roughen(skin, relief * 0.35, 0.13, seed + 7), surface);
}

/** Ragged outline of a torn plate: [x, z] points in order. */
function tornOutline(random, seed, width, depth, ragged) {
  const count = Math.round(((width + depth) * 2) / 0.17);
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const square = 1 / Math.max(Math.abs(cos) ** 5 + Math.abs(sin) ** 5, 1e-6) ** 0.2;
    const wander = 0.13 * noise(cos * 2.2, sin * 2.2, 0, seed) + 0.05 * noise(cos * 9, sin * 9, 3, seed) - 0.08;
    const bite = 0.98 + wander * ragged + (random() - 0.5) * 0.03;
    return [cos * square * bite * width * 0.5, sin * square * bite * depth * 0.5];
  });
}

/** Side wall between two outlines, uneven through its thickness like snapped concrete. */
function tornEdge(random, outline, thickness) {
  const layers = [0.5, 0.2, -0.2, -0.5].map((level) =>
    outline.map(([x, z]) => {
      const reach = 1 + (Math.abs(level) < 0.4 ? (random() - 0.3) * 0.07 : 0);
      return [x * reach, level * thickness, z * reach];
    }),
  );
  const points = [];
  for (let layer = 0; layer < layers.length - 1; layer++) {
    for (let i = 0; i < outline.length; i++) {
      const next = (i + 1) % outline.length;
      const [a, b, c, d] = [layers[layer][i], layers[layer][next], layers[layer + 1][i], layers[layer + 1][next]];
      points.push(...a, ...b, ...c, ...b, ...d, ...c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function tornFace(outline, height) {
  const contour = outline.map(([x, z]) => new THREE.Vector2(x, z));
  const triangles = THREE.ShapeUtils.triangulateShape(contour, []);
  const points = triangles.flatMap((corners) => (height > 0 ? corners : [...corners].reverse()).flatMap((i) => [outline[i][0], height, outline[i][1]]));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Reinforcing steel sticking out of a break, sagging at the free end. */
export function rebar(random, [x, y, z], [outX, outZ], length) {
  const sag = (random() - 0.65) * length * 0.8;
  const drift = (random() - 0.5) * length * 0.6;
  return bar(
    'rust',
    [
      [x - outX * 0.06, y, z - outZ * 0.06],
      [x + outX * length * 0.45, y + sag * 0.15, z + outZ * length * 0.45],
      [x + outX * length * 0.85 - outZ * drift, y + sag, z + outZ * length * 0.85 + outX * drift],
    ],
    0.009,
    5,
  );
}

/** Reinforced concrete torn out of a building, lying flat: [width, thickness, depth] in metres. */
export function tornSlab(seed, [width, thickness, depth], { bars = 12, ragged = 1 } = {}) {
  const random = createRandom(seed);
  const outline = tornOutline(random, seed, width, depth, ragged);
  const steel = Array.from({ length: bars }, () => {
    const [x, z] = outline[Math.floor(random() * outline.length)];
    const reach = Math.hypot(x, z);
    return rebar(random, [x, (random() - 0.5) * thickness * 0.5, z], [x / reach, z / reach], 0.15 + random() ** 2 * 0.8);
  });
  return join(
    made(tornFace(outline, thickness / 2), 'concrete'),
    made(tornFace(outline, -thickness / 2), 'concrete'),
    made(tornEdge(random, outline, thickness), 'fracture'),
    steel,
  );
}

/** Rolled steel I-section lying along x, web upright, sagging and twisted towards one end. */
export function girderBeam(seed, length, height, width, { twist = 0.25, bend = 0.12 } = {}) {
  const [flange, web] = [0.028, 0.016];
  const [h, w] = [height / 2, width / 2];
  const outline = [
    [-w, -h], [w, -h], [w, -h + flange], [web, -h + flange], [web, h - flange], [w, h - flange],
    [w, h], [-w, h], [-w, h - flange], [-web, h - flange], [-web, -h + flange], [-w, -h + flange],
  ];
  const geometry = profile('rust', outline, length);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i);
    const along = vertex.x / length + 0.5;
    vertex.applyAxisAngle(axisX, twist * along * along);
    position.setXYZ(i, vertex.x, vertex.y + bend * Math.sin(along * Math.PI) + noise(along * 5, 0, 0, seed) * 0.015, vertex.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}
