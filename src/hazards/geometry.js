import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRandom } from '../core/math.js';

const paint = (geometry, shade) => {
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const vertex = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const value = shade(vertex.fromBufferAttribute(position, i), i);
    colors.set([value, value, value], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
};

const hash = (v) => {
  const n = Math.sin(v.x * 127.1 + v.y * 311.7 + v.z * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

/** Displaces shared corners identically so faces stay joined. */
const roughen = (geometry, amount) => {
  const position = geometry.attributes.position;
  const vertex = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i);
    const x = hash(vertex) - 0.5;
    const y = hash({ x: vertex.z, y: vertex.x, z: vertex.y }) - 0.5;
    const z = hash({ x: vertex.y, y: vertex.z, z: vertex.x }) - 0.5;
    position.setXYZ(i, vertex.x + x * amount, vertex.y + y * amount, vertex.z + z * amount);
  }
  geometry.computeVertexNormals();
  return geometry;
};

/** Extrudes a side profile given as [z, y] points to the given width along x. */
const extrude = (points, width, bevel) => {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(-z, y)));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
  });
  geometry.translate(0, 0, -(width / 2 - bevel));
  geometry.rotateY(Math.PI / 2);
  return geometry;
};

const carBody = () =>
  extrude(
    [
      [-2.2, 0.3],
      [-2.16, 0.62],
      [-1.2, 0.86],
      [1.55, 0.94],
      [2.18, 0.86],
      [2.2, 0.36],
      [1.83, 0.3],
      [1.72, 0.66],
      [1.4, 0.8],
      [1.08, 0.66],
      [0.97, 0.3],
      [-0.97, 0.3],
      [-1.08, 0.66],
      [-1.4, 0.8],
      [-1.72, 0.66],
      [-1.83, 0.3],
    ],
    1.86,
    0.09,
  );

const carGlass = () =>
  extrude(
    [
      [-1.05, 0.82],
      [-0.35, 1.32],
      [0.8, 1.34],
      [1.6, 0.9],
    ],
    1.62,
    0.07,
  );

const jersey = () => {
  const geometry = extrude(
    [
      [-0.38, 0],
      [-0.36, 0.22],
      [-0.14, 0.42],
      [-0.11, 1.05],
      [0.11, 1.05],
      [0.14, 0.42],
      [0.36, 0.22],
      [0.38, 0],
    ],
    1,
    0.015,
  );
  return paint(geometry, (v, i) => 0.55 + v.y * 0.35 + (hash(v) - 0.5) * 0.2 + (i % 7) * 0.006);
};

const rock = () => {
  const geometry = roughen(new THREE.IcosahedronGeometry(0.5, 1), 0.3);
  return paint(geometry, (v) => 0.6 + hash(v) * 0.55);
};

const slab = () => {
  const geometry = roughen(new THREE.BoxGeometry(1, 1, 1, 5, 1, 4).toNonIndexed(), 0.11);
  return paint(geometry, (v) => (v.y > 0.3 ? 0.9 : 0.55) + hash(v) * 0.35);
};

const flatten = (geometry) => (geometry.index ? geometry.toNonIndexed() : geometry);

const wheel = () => {
  const tyre = paint(new THREE.CylinderGeometry(0.5, 0.5, 1, 14), () => 0.05);
  const hub = paint(new THREE.CylinderGeometry(0.3, 0.3, 1.04, 10), () => 0.5);
  const spoke = paint(new THREE.BoxGeometry(0.5, 1.08, 0.09), () => 0.12);
  return mergeGeometries([tyre, hub, spoke, spoke.clone().rotateY(Math.PI / 2)].map(flatten)).rotateZ(
    Math.PI / 2,
  );
};

const CONE_PROFILE = [
  [0.36, 0.06],
  [0.26, 0.34],
  [0.21, 0.5],
  [0.16, 0.66],
  [0.11, 0.82],
  [0.035, 1],
];

const cone = () => {
  const profile = CONE_PROFILE.map(([radius, height]) => new THREE.Vector2(radius, height));
  const body = flatten(new THREE.LatheGeometry(profile, 10));
  const colors = new Float32Array(body.attributes.position.count * 3);
  for (let i = 0; i < body.attributes.position.count; i += 3) {
    const position = body.attributes.position;
    const y = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3;
    const color = y > 0.34 && y < 0.66 ? [1.6, 1.6, 1.6] : [1, 0.22, 0.02];
    for (let j = 0; j < 3; j++) colors.set(color, (i + j) * 3);
  }
  body.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const base = paint(flatten(new THREE.BoxGeometry(0.9, 0.07, 0.9).translate(0, 0.035, 0)), () => 0.04);
  return mergeGeometries([body, base]);
};

const frond = () => {
  const geometry = new THREE.PlaneGeometry(1, 1, 8, 2).translate(0.5, 0, 0).rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  const random = createRandom(5);
  for (let i = 0; i < position.count; i++) {
    const along = position.getX(i);
    const across = position.getZ(i);
    const serration = across === 0 ? 1 : 0.6 + random() * 0.6;
    position.setZ(i, across * Math.sin(Math.PI * (0.08 + along * 0.9)) * serration);
    position.setY(i, Math.sin(along * Math.PI) * 0.22 - Math.abs(across) * 0.12);
  }
  geometry.computeVertexNormals();
  return geometry;
};

const trunk = () => {
  const geometry = new THREE.CylinderGeometry(0.5, 0.56, 1, 9, 5).rotateZ(Math.PI / 2);
  return paint(geometry, (v) => (Math.round((v.x + 0.5) * 5) % 2 ? 0.6 : 1));
};

export const createGeometries = () => ({
  box: new THREE.BoxGeometry(1, 1, 1),
  carBody: carBody(),
  carGlass: carGlass(),
  jersey: jersey(),
  rock: rock(),
  slab: slab(),
  wheel: wheel(),
  pipe: new THREE.CylinderGeometry(0.5, 0.5, 1, 7),
  cone: cone(),
  frond: frond(),
  trunk: trunk(),
});
