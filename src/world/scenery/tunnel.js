import * as THREE from 'three';
import { ROAD } from '../../config.js';
import { box, merge } from '../geometry.js';
import { GAP_SPACING, gapX } from '../roadLayout.js';
import { HALF_SECTION, SECTION } from '../tunnelSection.js';
import { addGlow, addMound, addRubblePile } from './kit.js';
import * as shapes from './kitGeometry.js';
import { exitSign } from './propGeometry.js';

const RUBBLE = '#a8b0ac';
const WHITE = new THREE.Color(1, 1, 1);
const colour = new THREE.Color();

const createShaftMaterial = ({ uTime, uNoise }) =>
  new THREE.ShaderMaterial({
    uniforms: { uTime, uNoise },
    vertexShader: `
      varying vec2 vUv;
      varying float vFacing;
      varying float vReach;
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vec3 n = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * vec3(normal.x, 0.0, normal.z));
        vReach = smoothstep(170.0, 40.0, -mvPosition.z) * smoothstep(2.0, 12.0, -mvPosition.z);
        vFacing = abs(dot(n, normalize(-mvPosition.xyz)));
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uNoise;
      varying vec2 vUv;
      varying float vFacing;
      varying float vReach;
      void main() {
        float motes = texture2D(uNoise, vec2(vUv.x * 2.0 + uTime * 0.01, vUv.y * 0.5 + uTime * 0.03)).r;
        float rays = smoothstep(0.3, 0.7, texture2D(uNoise, vec2(vUv.x * 5.0, 0.3)).g);
        float alpha = pow(max(vFacing, 0.0), 2.4) * mix(0.35, 1.0, vUv.y) * smoothstep(0.0, 0.12, vUv.y) * (0.3 + motes * 0.9) * (0.45 + rays * 0.8);
        gl_FragColor = vec4(vec3(0.72, 0.9, 0.92) * alpha * vReach * 0.62, 1.0);
      }`,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

export function tunnelKinds({ materials, uniforms }) {
  const prop = (geometry, perChunk, options) => ({
    geometry,
    perChunk,
    material: materials.prop,
    attributes: { aPower: 1 },
    ...options,
  });
  return {
    shaft: {
      geometry: new THREE.CylinderGeometry(2.5, 3.9, 9.4, 22, 1, true).translate(0, 4.6, 0),
      material: createShaftMaterial(uniforms),
      perChunk: 3,
      renderOrder: 6,
    },
    breach: prop(shapes.breach(), 2, { material: materials.rubble }),
    rib: prop(shapes.tunnelRib(SECTION), 6),
    brokenRib: prop(shapes.tunnelRib(HALF_SECTION.slice(0, 5)), 3),
    exitSign: prop(exitSign(), 6, { reflected: true }),
    pipe: prop(
      merge([
        box(0.3, 0.3, 1, 0, 3.4, 0, '#6a7678'),
        box(0.18, 0.18, 1, 0, 2.9, 0, '#6a4a28'),
        box(0.08, 0.14, 1, 0, 1.1, 0, '#d8d2b0', 0.12),
      ]),
      10,
    ),
    portal: prop(shapes.portal(), 1, { material: materials.rubble, castShadow: true, receiveShadow: true, reflected: true }),
  };
}

function addStripLights(chunk) {
  const { random } = chunk;
  chunk.every(8, (s) => {
    for (const side of [-1, 1]) {
      const fault = random();
      const power = fault < 0.12 ? 0 : fault < 0.22 ? -random() : 1;
      chunk.add('strip', { s, x: side * 5.4, y: 6.82, roll: -side * 0.24, sx: 0.42, sy: 0.1, sz: 3.6 }, colour.set('#cdeee6'), [power]);
      if (power) addGlow(chunk, { s, x: side * 5.4, y: 6.65 }, 1.7, '#8fd8cc', 0.4, power < 0 ? 5 : 0);
    }
  });
}

function addCeilingGaps(chunk) {
  const { random } = chunk;
  for (let index = Math.ceil(chunk.from / GAP_SPACING - 0.5); (index + 0.5) * GAP_SPACING < chunk.to; index++) {
    const s = (index + 0.5) * GAP_SPACING;
    const x = gapX(index);
    if (s > chunk.legStart + 12 && s + 12 < chunk.legEnd) {
      chunk.add('shaft', { s, x: x * 1.1, sz: 1.5, roll: 0.16 });
      chunk.add('breach', { s, x, y: 6.9, yaw: (index % 3) * 0.2 }, WHITE, [1]);
    }
    const side = x < 0 ? -1 : 1;
    addMound(chunk, s + 2, side * (ROAD.tunnelWall + 1.4), 0.6 + random() * 0.2, RUBBLE);
    addMound(chunk, s - 4, side * (ROAD.tunnelWall + 1), 0.5, RUBBLE);
    addRubblePile(chunk, s - 7, -side * (ROAD.tunnelWall - 0.7), 0.6, '#7c8480');
    chunk.add('brokenRib', { s: s + 6.5, x: side * 0.6, yaw: side > 0 ? 0 : Math.PI, roll: side * 0.16 }, WHITE, [1]);
  }
}

function addSteelAndSigns(chunk) {
  chunk.every(11, (s) => {
    const fromGap = Math.abs((s % GAP_SPACING) - GAP_SPACING / 2);
    if (fromGap > 7) chunk.add('rib', { s, x: 0 }, WHITE, [1]);
  });
  chunk.every(26, (s) => {
    for (const side of [-1, 1]) {
      const power = chunk.random() < 0.15 ? -chunk.random() : 1;
      chunk.add('exitSign', { s: s + (side > 0 ? 8 : 0), x: side * (ROAD.tunnelWall - 0.28), y: 2.15, roll: chunk.random() < 0.2 ? 0.2 : 0 }, WHITE, [power]);
      addGlow(chunk, { s: s + (side > 0 ? 8 : 0), x: side * (ROAD.tunnelWall - 0.9), y: 2.15 }, 1.9, '#1fae66', 0.5, power < 0 ? 5 : 0);
    }
  });
}

export function buildTunnel(chunk) {
  addStripLights(chunk);
  addCeilingGaps(chunk);
  addSteelAndSigns(chunk);
  chunk.add('litter', { s: chunk.from + chunk.length / 2, x: 0 }, WHITE, [1]);
  chunk.every(15, (s) => {
    for (const side of [-1, 1]) {
      chunk.add('pipe', { s: Math.min(s + 7.5, chunk.to - 1), x: side * (ROAD.tunnelWall - 0.2), sz: 15.2 }, WHITE, [1]);
    }
  });
  for (let i = 0; i < 4; i++) {
    const side = chunk.random() < 0.5 ? -1 : 1;
    addRubblePile(chunk, chunk.from + chunk.random() * chunk.length, side * (8.4 + chunk.random() * 0.5), 0.5, '#565a5a');
  }
}
