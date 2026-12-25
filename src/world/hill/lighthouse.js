import * as THREE from 'three';
import { box, merge, paint } from '../geometry.js';
import { ironPost } from '../organic.js';

const WHITEWASH = { hex: '#cfcabd', photo: 'plasterPeeling' };
const RED = { hex: '#8e2a1f', photo: 'plasterPeeling' };
const STONE = { hex: '#7b776d', photo: 'stone' };
const IRON = { hex: '#2c2f30', gloss: 0.2 };
const DARK_GLASS = { hex: '#10161a', gloss: 0.9 };
/** Metres from its foot to its lamp. */
export const LAMP_HEIGHT = 27.6;
const BEAM = { length: 150, start: 0.7, end: 9 };

const ring = (profile, look, sides = 22) => paint(ironPost(profile, sides), look);

/** The old light above the harbour, about 31 m high, with the house of its keeper. The lamp faces every way. */
export function lighthouse() {
  const window = (y, radius) => box(0.8, 1.3, 0.3, 0, y, radius, DARK_GLASS);
  const railing = Array.from({ length: 12 }, (_, i) => {
    const angle = (i / 12) * Math.PI * 2;
    return box(0.07, 1.1, 0.07, Math.cos(angle) * 3.35, 25.5, Math.sin(angle) * 3.35, IRON);
  });
  return merge([
    ring([[4.9, -6], [4.9, 0.9], [4.5, 1.1]], STONE),
    ring([[4.1, 1], [3.5, 8]], WHITEWASH),
    ring([[3.5, 8], [3.05, 15]], RED),
    ring([[3.05, 15], [2.6, 23.6], [2.75, 23.9]], WHITEWASH),
    ring([[2.75, 23.9], [3.55, 24.6], [3.55, 24.95], [1.9, 25]], STONE),
    ring([[1.95, 24.9], [1.95, 26.1]], RED),
    ring([[1.85, 26.1], [1.85, 29.1]], { hex: '#ffdf9e', gloss: 0.5, glow: 0.5 }, 12),
    ring([[2.25, 29.05], [2.1, 29.4], [1.2, 30.5], [0.25, 31.1], [0.06, 33]], IRON),
    ring([[3.38, 25.98], [3.38, 26.08], [3.28, 26.08], [3.28, 25.98]], IRON),
    ...railing,
    window(4.6, 3.75), window(11.6, 3.25), window(18.8, 2.85),
    box(9, 4.2, 6.4, -9.2, 0.4, 0.4, WHITEWASH),
    paint(new THREE.CylinderGeometry(3.9, 3.9, 9.6, 3).rotateX(Math.PI / 2).rotateY(Math.PI / 2).scale(1, 0.72, 1).translate(-9.2, 3.9, 0.4), { hex: '#4a2c22', photo: 'roofing' }),
    box(0.9, 2.6, 0.9, -12, 5.6, 0.4, STONE),
    ...[-11.6, -9.2, -6.8].map((x) => box(1, 1.3, 0.2, x, 1.3, 3.62, { hex: '#ffbf6a', glow: 0.8 })),
  ]);
}

/** Two cones of light that point away from each other along x, with the lamp at the origin. */
export function beamGeometry() {
  const cone = new THREE.CylinderGeometry(BEAM.end, BEAM.start, BEAM.length, 20, 1, true).translate(0, BEAM.length / 2, 0).rotateZ(-Math.PI / 2);
  const both = new THREE.BufferGeometry();
  const { position, normal, uv } = cone.attributes;
  const join = (attribute, isTurned) => new THREE.Float32BufferAttribute([...attribute.array, ...attribute.array.map((value, i) => (isTurned && i % 3 !== 1 ? -value : value))], attribute.itemSize);
  both.setAttribute('position', join(position, true));
  both.setAttribute('normal', join(normal, true));
  both.setAttribute('uv', join(uv, false));
  both.setIndex([...cone.index.array, ...[...cone.index.array].map((corner) => corner + position.count)]);
  return both;
}

/** Light in the mist: as dense as the way through the cone is long, fading with the distance from the lamp. */
export const createBeamMaterial = ({ uNoise, uTime }) =>
  new THREE.ShaderMaterial({
    uniforms: { uNoise, uTime },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vOut;
      varying vec3 vToEye;
      void main() {
        vUv = uv;
        vec4 at = modelMatrix * vec4(position, 1.0);
        vOut = mat3(modelMatrix) * normal;
        vToEye = cameraPosition - at.xyz;
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: `
      uniform sampler2D uNoise;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vOut;
      varying vec3 vToEye;
      void main() {
        float through = abs(dot(normalize(vOut), normalize(vToEye)));
        float mist = 0.6 + 0.8 * texture2D(uNoise, vec2(vUv.y * 1.7 - uTime * 0.012, 0.37)).r;
        gl_FragColor = vec4(vec3(1.0, 0.92, 0.74), through * through * pow(1.0 - vUv.y, 1.7) * mist * 0.55);
      }`,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
  });
