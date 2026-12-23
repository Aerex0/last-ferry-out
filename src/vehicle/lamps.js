import * as THREE from 'three';
import { onTop, tailZ } from './bodyShell.js';
import { bothSides, facePlate, indexedGeometry, merge, reshape, withChannel, withColor } from './geometry.js';

export const FASCIA_INSET = 0.1;
export const CHANNELS = { tail: 0, brake: 1, headLeft: 2, headRight: 3, ember: 4 };

const RED = 0xff0008;
const DEEP_RED = 0x5a0004;
const WHITE = 0xdcebff;
const DIM_WHITE = 0x8fa8c0;

export const onFascia = (geometry, offset) =>
  reshape(geometry, (vertex) => {
    vertex.z += tailZ(vertex.x) - FASCIA_INSET + offset;
  });

const slant = (x, y, width, height, lean) => [
  [x, y], [x + width, y], [x + width + lean, y + height], [x + lean, y + height],
];

/** Talon graphic for the right side: a broken upper blade, a hooked claw and three leaning slats. */
const BLADE = [
  slant(0.215, 0.752, 0.15, 0.034, 0.014),
  slant(0.379, 0.755, 0.15, 0.034, 0.014),
  slant(0.543, 0.758, 0.15, 0.034, 0.014),
  [[0.707, 0.761], [0.845, 0.765], [0.868, 0.735], [0.82, 0.52], [0.78, 0.5], [0.822, 0.727], [0.72, 0.727]],
];
const SLATS = [
  slant(0.425, 0.625, 0.062, 0.105, 0.034),
  slant(0.53, 0.575, 0.062, 0.155, 0.05),
  slant(0.635, 0.525, 0.062, 0.205, 0.066),
];
const CENTRE_CHEVRON = [
  [[-0.075, 0.2], [0, 0.155], [0.075, 0.2], [0.075, 0.24], [0, 0.195], [-0.075, 0.24]],
];

function grow(outline, amount) {
  const [cx, cy] = [0, 1].map((axis) => outline.reduce((sum, point) => sum + point[axis], 0) / outline.length);
  return outline.map(([x, y]) => [x + Math.sign(x - cx) * amount, y + Math.sign(y - cy) * amount]);
}

function tailElements(outlines, channel) {
  return outlines.flatMap((outline) => [
    withColor(onFascia(facePlate(grow(outline, 0.008), 0.03), 0.012), DEEP_RED),
    withColor(onFascia(facePlate(outline, 0.045), 0.012), RED),
  ]).map((geometry) => withChannel(geometry, channel));
}

/** The same talon, laid over the front wing in top view [z, x]. */
const FRONT_BLADE = [
  [[-1.985, 0.44], [-1.965, 0.43], [-1.69, 0.625], [-1.71, 0.64]],
  [[-1.715, 0.645], [-1.69, 0.64], [-1.705, 0.74], [-1.735, 0.735]],
];
const FRONT_SLATS = [0, 1, 2].map((i) => {
  const z = -1.9 + i * 0.07;
  const x = 0.56 + i * 0.045;
  return [[z, x], [z + 0.042, x + 0.022], [z - 0.005, x + 0.13], [z - 0.045, x + 0.11]];
});

function drape([a, b, c, d], lift) {
  const steps = 6;
  const positions = [];
  const indices = [];
  for (let i = 0; i <= steps; i++) {
    for (let k = 0; k <= steps; k++) {
      const at = [0, 1].map((axis) => {
        const from = a[axis] + ((d[axis] - a[axis]) * i) / steps;
        const to = b[axis] + ((c[axis] - b[axis]) * i) / steps;
        return from + ((to - from) * k) / steps;
      });
      const { position, normal } = onTop(...at);
      positions.push(position[0] + normal[0] * lift, position[1] + normal[1] * lift, position[2]);
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < steps; k++) {
      const p = i * (steps + 1) + k;
      indices.push(p, p + 1, p + steps + 1, p + 1, p + steps + 2, p + steps + 1);
    }
  }
  return indexedGeometry(positions, indices);
}

function headLamp() {
  return [
    ...FRONT_BLADE.map((quad) => withColor(drape(quad, 0.012), WHITE)),
    ...FRONT_SLATS.map((quad) => withColor(drape(quad, 0.012), DIM_WHITE)),
  ];
}

const EXHAUST_GLOW = 0xff5a10;

/** Every self-lit part in one mesh; levels[channel] scales the light of each group. */
export function createLamps(exhaustGlow) {
  const [right, left] = [0, 1].map((index) => headLamp().map((geometry) => bothSides(geometry)[index]));
  const geometry = merge(
    [
      ...tailElements(BLADE, CHANNELS.tail).flatMap(bothSides),
      ...tailElements(SLATS, CHANNELS.brake).flatMap(bothSides),
      ...tailElements(CENTRE_CHEVRON, CHANNELS.brake),
      ...right.map((part) => withChannel(part, CHANNELS.headRight)),
      ...left.map((part) => withChannel(part, CHANNELS.headLeft)),
      ...exhaustGlow.map((part) => withChannel(withColor(part, EXHAUST_GLOW), CHANNELS.ember)),
    ],
    ['color', 'channel'],
  );
  const levels = [1, 1, 1, 1, 0];
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lampLevels = { value: levels };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float channel;\nuniform float lampLevels[5];')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= lampLevels[int(channel + 0.5)];');
  };
  return { mesh: new THREE.Mesh(geometry, material), levels };
}
