import * as THREE from 'three';
import { ROAD } from '../../config.js';
import { box, merge, paint } from '../geometry.js';
import { addGlow, addRubblePile } from './kit.js';
import * as shapes from './kitGeometry.js';

export const GAP_SPACING = 44;
export const gapX = (index) => Math.sin(index * 2.4) * 3.5;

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
        vReach = smoothstep(130.0, 30.0, -mvPosition.z);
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
        float motes = texture2D(uNoise, vec2(vUv.x * 2.0, vUv.y * 0.7 + uTime * 0.04)).r;
        float alpha = pow(vFacing, 2.0) * smoothstep(0.0, 0.3, vUv.y) * (0.25 + motes * 1.1);
        gl_FragColor = vec4(vec3(0.55, 0.7, 0.75) * alpha * vReach * 0.36, 1.0);
      }`,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

export function tunnelKinds({ materials, uniforms }) {
  return {
    shaft: {
      geometry: new THREE.CylinderGeometry(1.7, 3.4, 8.4, 20, 1, true).translate(0, 4.2, 0),
      material: createShaftMaterial(uniforms),
      perChunk: 2,
      renderOrder: 6,
    },
    skylight: {
      geometry: merge([paint(new THREE.PlaneGeometry(18, 18).rotateX(Math.PI / 2), '#cfe6ee', 0.3)]),
      material: materials.prop,
      attributes: { aPower: 1 },
      perChunk: 2,
      reflected: true,
    },
    pipe: {
      geometry: merge([
        box(0.3, 0.3, 1, 0, 3.4, 0, '#6a7678'),
        box(0.18, 0.18, 1, 0, 2.9, 0, '#6a4a28'),
        box(0.08, 0.14, 1, 0, 1.1, 0, '#d8d2b0', 0.12),
      ]),
      material: materials.prop,
      attributes: { aPower: 1 },
      perChunk: 10,
    },
    portal: {
      geometry: shapes.portal(),
      material: materials.prop,
      attributes: { aPower: 1 },
      perChunk: 1,
      castShadow: true,
      receiveShadow: true,
      reflected: true,
    },
  };
}

function addStripLights(chunk) {
  const { random } = chunk;
  chunk.every(8, (s) => {
    for (const side of [-1, 1]) {
      const fault = random();
      const power = fault < 0.12 ? 0 : fault < 0.22 ? -random() : 1;
      chunk.add('strip', { s, x: side * 5.4, y: 6.82, roll: -side * 0.24, sx: 0.42, sy: 0.1, sz: 3.6 }, colour.set('#cdeee6'), [power]);
      if (power) addGlow(chunk, { s, x: side * 5.4, y: 6.65 }, 1.7, '#8fd8cc', 0.45, power < 0 ? 5 : 0);
    }
  });
}

function addCeilingGaps(chunk) {
  const { random } = chunk;
  for (let index = Math.ceil(chunk.from / GAP_SPACING - 0.5); (index + 0.5) * GAP_SPACING < chunk.to; index++) {
    const s = (index + 0.5) * GAP_SPACING;
    const x = gapX(index);
    // The daylight panel reaches past its hole and would show outside the exit portal.
    if (s + 24 < chunk.legEnd) {
      chunk.add('shaft', { s, x: x * 1.1, sz: 1.3 });
      chunk.add('skylight', { s: s + 6, x, y: 8, sz: 1.8 }, WHITE, [1]);
    }
    const side = x < 0 ? -1 : 1;
    addRubblePile(chunk, s, side * (ROAD.tunnelWall - 1), 1.3, '#5c6060');
    for (let i = 0; i < 3; i++) {
      chunk.add(
        'block',
        { s: s + (random() - 0.5) * 8, x: x + (random() - 0.5) * 3, y: 6.5 + random() * 0.5, roll: random() - 0.5, pitch: random() - 0.5, sx: 0.12, sy: 1.6, sz: 0.12 },
        colour.setRGB(0.06, 0.035, 0.025),
        [1],
      );
    }
  }
}

export function buildTunnel(chunk) {
  addStripLights(chunk);
  addCeilingGaps(chunk);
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
