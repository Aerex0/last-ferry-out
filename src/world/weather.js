import * as THREE from 'three';
import { createRandom } from '../core/math.js';

const RAIN_COUNT = 3000;
const ASH_COUNT = 500;
const SHEET_COUNT = 12;

/** Quads scattered in a box; the vertex shader wraps that box around the camera. */
function createField(count, seed) {
  const random = createRandom(seed);
  const corners = [-1, -1, 1, -1, 1, 1, -1, 1];
  const offsets = new Float32Array(count * 12);
  const quad = new Float32Array(count * 8);
  const index = [];
  for (let i = 0; i < count; i++) {
    const offset = [random(), random(), random()];
    for (let v = 0; v < 4; v++) offsets.set(offset, i * 12 + v * 3);
    quad.set(corners, i * 8);
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(offsets, 3));
  geometry.setAttribute('corner', new THREE.BufferAttribute(quad, 2));
  geometry.setIndex(index);
  return geometry;
}

const WRAP = `
attribute vec2 corner;
uniform float uTime;
uniform vec3 uBox;
varying vec2 vCorner;
varying float vSeed;
vec3 wrapped(vec3 drift, float lift) {
  vec3 centre = cameraPosition + vec3(0.0, lift, 0.0);
  return centre + mod(position * uBox + drift - centre, uBox) - uBox * 0.5;
}`;

const RAIN_VERTEX = `
${WRAP}
uniform vec3 uCameraVelocity;
varying float vClear;
void main() {
  vCorner = corner;
  vSeed = position.x;
  vec3 fall = vec3(-3.5, -26.0 - position.z * 8.0, 0.0);
  vec3 head = wrapped(fall * uTime, 4.0);
  vec3 streak = (fall - uCameraVelocity) * 0.022;
  vec3 side = normalize(cross(streak, head - cameraPosition));
  vec3 world = head + streak * (corner.y * 0.5) + side * corner.x * 0.006;
  vClear = smoothstep(3.0, 11.0, distance(world, cameraPosition));
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}`;

const RAIN_FRAGMENT = `
uniform float uAmount;
varying vec2 vCorner;
varying float vClear;
void main() {
  float alpha = (1.0 - abs(vCorner.x)) * (1.0 - vCorner.y * vCorner.y) * 0.3 * uAmount * vClear;
  gl_FragColor = vec4(vec3(0.62, 0.65, 0.68), alpha);
}`;

const ASH_VERTEX = `
${WRAP}
void main() {
  vCorner = corner;
  vSeed = position.y;
  vec3 drift = vec3(5.0, -0.7, 1.5) * uTime * (0.5 + position.z);
  drift.y += sin(uTime * 1.3 + position.x * 40.0);
  vec4 view = viewMatrix * vec4(wrapped(drift, 3.0), 1.0);
  view.xy += corner * (0.025 + position.z * 0.035);
  gl_Position = projectionMatrix * view;
}`;

const ASH_FRAGMENT = `
uniform float uAmount;
varying vec2 vCorner;
varying float vSeed;
void main() {
  float alpha = max(0.0, 1.0 - dot(vCorner, vCorner)) * uAmount;
  vec3 colour = vSeed > 0.88 ? vec3(4.0, 1.1, 0.15) : vec3(0.22, 0.17, 0.13);
  gl_FragColor = vec4(colour, alpha);
}`;

const SHEET_VERTEX = `
${WRAP}
varying float vHeight;
void main() {
  vCorner = corner;
  vSeed = position.x;
  vec3 drift = vec3(11.0, 0.0, 2.0) * uTime;
  vec3 centre = wrapped(drift, 0.0);
  centre.y = 1.0 + position.y * 5.0;
  vec4 view = viewMatrix * vec4(centre, 1.0);
  view.xy += corner * vec2(15.0, 3.8);
  vHeight = centre.y + corner.y * 3.8;
  gl_Position = projectionMatrix * view;
}`;

const SHEET_FRAGMENT = `
uniform float uAmount;
uniform float uTime;
uniform vec3 uTint;
uniform sampler2D uNoise;
varying vec2 vCorner;
varying float vSeed;
varying float vHeight;
void main() {
  vec2 at = vCorner * vec2(0.55, 0.22) + vec2(vSeed * 7.0 - uTime * 0.05, vSeed);
  float wisps = texture2D(uNoise, at).r * 0.65 + texture2D(uNoise, at * 2.7 - uTime * 0.04).g * 0.35;
  float shape = max(0.0, 1.0 - dot(vCorner, vCorner));
  gl_FragColor = vec4(uTint, shape * smoothstep(0.0, 2.0, vHeight) * smoothstep(0.3, 0.75, wisps) * uAmount * 0.34);
}`;

export function createWeather({ scene, camera, track, quality }, shared) {
  const create = (count, seed, box, vertexShader, fragmentShader, extra) => {
    const uniforms = {
      uTime: shared.uTime,
      uBox: { value: new THREE.Vector3(...box) },
      uAmount: { value: 0 },
      ...extra,
    };
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(createField(count, seed), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 7;
    scene.add(mesh);
    return { mesh, uniforms, count };
  };

  const velocity = new THREE.Vector3();
  const rain = create(RAIN_COUNT, 1, [40, 22, 56], RAIN_VERTEX, RAIN_FRAGMENT, {
    uCameraVelocity: { value: velocity },
  });
  const ash = create(ASH_COUNT, 2, [44, 16, 60], ASH_VERTEX, ASH_FRAGMENT);
  const sheets = create(SHEET_COUNT, 3, [90, 8, 110], SHEET_VERTEX, SHEET_FRAGMENT, {
    uTint: { value: new THREE.Color() },
    uNoise: shared.uNoise,
  });

  const show = (field, amount, density) => {
    field.uniforms.uAmount.value = amount;
    field.mesh.visible = amount > 0.02;
    field.mesh.geometry.setDrawRange(0, Math.floor(field.count * density) * 6);
  };

  const update = (player, atmosphere) => {
    const density = Math.min(1, quality.settings.particleScale);
    const yaw = track.yaw(player.s);
    velocity.set(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(player.speed);
    sheets.uniforms.uTint.value.fromArray(atmosphere.fogColor).multiplyScalar(1.35);
    show(rain, atmosphere.rain, density);
    show(ash, atmosphere.dust, density);
    show(sheets, atmosphere.dust * (1 - atmosphere.enclosed), 1);
  };

  return { update };
}
