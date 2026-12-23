import * as THREE from 'three';
import { damp } from '../core/math.js';
import { EXHAUSTS } from './bodyDetails.js';
import { merge } from './geometry.js';

const LENGTH = { boost: 1.7, pop: 0.6 };
const RADIUS = 0.068;
const POP_SECONDS = 0.07;
const POP_FROM_SPEED = 12;

const vertexShader = /* glsl */ `
  attribute float along;
  attribute float pipe;
  uniform float time;
  uniform float reach;
  varying float vAlong;
  varying float vPipe;
  varying vec3 vNormal;
  varying vec3 vToEye;

  void main() {
    float flicker = 0.8 + 0.2 * sin(time * 91.0 + pipe * 2.3) * sin(time * 57.0 + pipe);
    float whip = along * along * 0.03;
    vec3 at = position;
    at.xy += whip * vec2(sin(time * 73.0 + pipe * 4.0 + along * 5.0), cos(time * 61.0 + pipe * 3.0 + along * 6.0));
    at.z += along * reach * flicker;
    vec4 view = modelViewMatrix * vec4(at, 1.0);
    vAlong = along;
    vPipe = pipe;
    vNormal = normalMatrix * normal;
    vToEye = -view.xyz;
    gl_Position = projectionMatrix * view;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float time;
  uniform float strength;
  uniform float heat;
  varying float vAlong;
  varying float vPipe;
  varying vec3 vNormal;
  varying vec3 vToEye;

  void main() {
    float core = pow(abs(dot(normalize(vNormal), normalize(vToEye))), 1.6);
    float shocks = 0.65 + 0.55 * cos(vAlong * 26.0 - time * 9.0 + vPipe);
    float fade = (1.0 - vAlong) * (1.0 - vAlong);
    vec3 cold = mix(vec3(1.2, 2.2, 6.0), vec3(3.4, 1.0, 1.6), vAlong);
    vec3 hot = mix(vec3(5.0, 3.0, 1.2), vec3(4.0, 0.8, 0.1), vAlong);
    vec3 light = mix(cold, hot, heat) * (1.0 + 2.0 * core);
    float level = max(light.r, max(light.g, light.b));
    gl_FragColor = vec4(light / level, level * strength * core * shocks * fade);
  }
`;

function flameGeometry({ x, y, z }, pipe) {
  const profile = Array.from({ length: 13 }, (_, i) => {
    const along = i / 12;
    return new THREE.Vector2(RADIUS * (1 - along) ** 0.7 * (1 + 0.8 * along) + 0.001, along);
  });
  const geometry = new THREE.LatheGeometry(profile, 14);
  const position = geometry.getAttribute('position');
  const along = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    along[i] = position.getY(i);
    position.setY(i, 0);
  }
  geometry.setAttribute('along', new THREE.BufferAttribute(along, 1));
  geometry.setAttribute('pipe', new THREE.BufferAttribute(new Float32Array(position.count).fill(pipe * 5), 1));
  return geometry.rotateX(Math.PI / 2).translate(x, y, z);
}

/** Thin jets behind the exhausts: long and blue while boosting, a short orange pop at each upshift. */
export function createExhaustFlames() {
  const uniforms = { time: { value: 0 }, reach: { value: 0 }, strength: { value: 0 }, heat: { value: 0 } };
  const object = new THREE.Mesh(
    merge(EXHAUSTS.map(flameGeometry), ['along', 'pipe']),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  object.frustumCulled = false;
  object.renderOrder = 3;
  let lastGear = 1;
  let pop = 0;

  const update = (dt, { boosting, speed, gear }) => {
    pop = gear > lastGear && speed > POP_FROM_SPEED ? POP_SECONDS : Math.max(0, pop - dt);
    lastGear = gear;
    uniforms.time.value += dt;
    uniforms.strength.value = damp(uniforms.strength.value, boosting || pop > 0 ? 1 : 0, 30, dt);
    uniforms.reach.value = damp(uniforms.reach.value, boosting ? LENGTH.boost : LENGTH.pop, 14, dt);
    uniforms.heat.value = damp(uniforms.heat.value, boosting ? 0 : 1, 20, dt);
  };

  return { object, update };
}
