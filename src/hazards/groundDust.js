import * as THREE from 'three';
import { ROAD } from '../config.js';
import { createRandom, lerp } from '../core/math.js';
import { AIR_LIGHT } from '../fx/particleShader.js';
import { DUST_LIGHT, PUFF_VERTEX } from './dustShader.js';
import { INNER_EDGE, PATTERN } from './groundPlates.js';
import { STRETCH_PARS, SUNK_PARS } from './groundShader.js';

/** What comes out of one place: jets of dirt that shoot up from the ground, and billows of dust that roll out of it. */
const JETS = { count: 5, width: [2, 4.2], life: [0.9, 1.7], out: [-2, 9], along: 8 };
const BILLOWS = { count: 2, width: [3.6, 7], life: [1.6, 2.8], up: [4, 11], out: [1, 6], along: 2 };
/** Places for each repeat of the pattern: how many, from where to where across the road, and how fast the dirt shoots up in m/s. */
const PLACES = {
  left: { count: 7, across: [-INNER_EDGE - 3.4, -INNER_EDGE - 1.2], up: [11, 27], seed: 41 },
  road: { count: 6, across: [-6.5, 6.5], up: [6, 16], seed: 42 },
  right: { count: 7, across: [INNER_EDGE + 1.2, INNER_EDGE + 3.4], up: [11, 27], seed: 43 },
};

const vertexShader = /* glsl */ `
  ${SUNK_PARS}
  ${STRETCH_PARS}
  // Where it starts: x and s, and whether it is a jet, 1, or a billow, 0.
  attribute vec3 aFrom;
  // How fast it goes out from the road, up, and along it.
  attribute vec3 aSpeed;
  // How wide it gets, how long it lives, when it starts and its seed.
  attribute vec4 aPuff;
  // The surface of the road, see roadMaterial.js.
  attribute vec4 aLook;
  varying vec3 vJet;
  varying vec3 vBeam;
  // Metres to the wall of the tunnel.
  varying float vRoom;
  ${PUFF_VERTEX}
  ${AIR_LIGHT}

  void main() {
    vec4 clock = groundClock(aHome.x + 1.0, int(aHome.y));
    float age = clock.x - aFrom.y * clock.y - aPuff.z;
    float old = age / aPuff.y;
    if (old <= 0.0 || old >= 1.0) {
      gl_Position = vec4(0.0, 0.0, -2.0, 1.0);
      return;
    }
    bool isTunnel = aLook.x < -2.5;
    float gone = (1.0 - exp(-2.6 * age)) / 2.6;
    vec3 moved = aSpeed * clock.z * gone * vec3(1.0, isTunnel ? 0.5 : 1.0, 1.0);
    float wide = aPuff.x * mix(0.3, 1.0, sqrt(old)) * mix(0.6, 1.0, clock.z) * (isTunnel ? 0.7 : 1.0);
    float alpha = smoothstep(0.0, 0.04, old) * (1.0 - smoothstep(0.35, 1.0, old));
    float x = aFrom.x + moved.x;
    // Nothing drifts over the lanes that are still to be driven.
    if (aHome.y != 1.0) x = sign(x) * min(max(abs(x), ${INNER_EDGE} - 0.5 + wide * 0.5), isTunnel ? ${ROAD.tunnelWall - 0.8} : 100.0);
    float across = x;
    float heading;
    vec3 middle = alongRoad(vec3(x, 0.24 * wide + moved.y, -aFrom.y - moved.z), aFrom.y, heading);
    vec2 size = vec2(wide);
    vec2 up = vec2(0.0, 1.0);
    vJet = vec3(aFrom.z, 0.0, 0.0);
    if (aFrom.z > 0.5) {
      // A jet stays on the ground while its tip rises and falls.
      float tall = max(0.6, moved.y - 2.2 * age * age);
      vec3 rising = vec3(cos(heading) * (x - aFrom.x) - sin(heading) * moved.z, tall, -sin(heading) * (x - aFrom.x) - cos(heading) * moved.z);
      middle = alongRoad(vec3(aFrom.x, -0.5, -aFrom.y), aFrom.y, heading) + 0.5 * rising;
      across = 0.5 * (aFrom.x + x);
      vec2 seen = (viewMatrix * vec4(rising, 0.0)).xy;
      size = vec2(max(wide, 0.5 * tall), max(length(seen), 0.5));
      up = seen / size.y;
      vJet.yz = vec2(moved.y, tall);
    }
    vBeam = beamLight(middle);
    vec4 mvPosition = puffCorner(middle, size, up, aPuff.w, alpha);
    vec3 corner = (mvPosition.xyz - (viewMatrix * vec4(middle, 1.0)).xyz) * mat3(viewMatrix);
    across += dot(corner, vec3(cos(heading), 0.0, -sin(heading)));
    vRoom = isTunnel ? ${ROAD.tunnelWall} - sign(x) * across : 9.0;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform sampler2D billows;
  uniform sampler2D uNoise;
  varying vec2 vUv;
  varying vec3 vLook;
  varying vec3 vSight;
  varying float vHeight;
  varying vec3 vJet;
  varying vec3 vBeam;
  varying float vRoom;
  ${DUST_LIGHT}

  void main() {
    vec2 from = vLook.x * vec2(3.1, 7.7);
    vec2 round = vUv;
    vec2 slope;
    float thickness;
    float open;
    if (vJet.x > 0.5) {
      float high = vUv.y * 0.5 + 0.5;
      round = vec2(vUv.x / (0.2 + 0.8 * high), 0.0);
      vec3 streaks = texture2D(uNoise, vec2(round.x * 0.25, (high * vJet.z - vJet.y) * 0.065) + from).rgb;
      thickness = (1.0 - abs(round.x)) * 0.8 - high * 0.85 - (0.58 - streaks.r) * 2.8;
      slope = streaks.gb * 2.0 - 1.0;
      open = smoothstep(0.38, 0.62, streaks.r);
    } else {
      mat2 turn = mat2(cos(vLook.z), sin(vLook.z), -sin(vLook.z), cos(vLook.z));
      vec3 heads = texture2D(billows, turn * vUv * 0.17 + from).rgb;
      thickness = 1.0 - length(vUv) - (0.86 - heads.r) * 1.3;
      slope = (heads.gb * 2.0 - 1.0) * turn;
      open = smoothstep(0.45, 0.85, heads.r);
    }
    float alpha = smoothstep(0.0, mix(0.8, 0.7, vJet.x), thickness) * vLook.y * smoothstep(0.0, mix(1.6, 0.4, vJet.x), vHeight) * smoothstep(0.0, 1.2, vRoom);
    if (alpha < 0.01) discard;
    vec3 normal = normalize(vec3(round * 0.9 - slope * 0.9, sqrt(max(0.0, 1.0 - dot(round, round))) + 0.2));
    vec3 color = litDust(normalize(normal * mat3(viewMatrix)), fogSun.xyz, vHeight, open, vJet.x * 0.25);
    color += glowingDust(vSight, fogSun.xyz, 1.0 - 0.7 * alpha) + dust * vBeam * mix(0.2, 0.6, open);
    gl_FragColor = vec4(color, alpha);
    #include <fog_fragment>
  }
`;

const between = ([from, to], t) => lerp(from, to, t);

/** Lists of the attributes of all jets and billows of one lane. */
function createPuffs({ count, across, up, seed }) {
  const random = createRandom(seed);
  const puffs = [];
  const add = (isJet, x, s, fast, start, { width, life, out, along }) =>
    puffs.push({
      aFrom: [x, s, isJet],
      aSpeed: [Math.sign(x) * between(out, random()), fast, (random() - 0.5) * 2 * along],
      aPuff: [between(width, random()), between(life, random()), start, random()],
    });
  for (let place = 0; place < count; place++) {
    const x = between(across, random());
    const s = ((place + random()) / count) * PATTERN.length;
    const fast = between(up, random() ** 1.5);
    const start = random() * 0.2;
    for (let i = 0; i < BILLOWS.count; i++) add(0, x, s + random() - 0.5, between(BILLOWS.up, random()), start + 0.1, BILLOWS);
    for (let i = 0; i < JETS.count; i++) add(1, x + (random() - 0.5) * 0.8, s + (random() - 0.5) * 1.6, fast * lerp(1, 0.4, i / JETS.count), start + i * 0.05, JETS);
  }
  return puffs;
}

/** One quad per puff of one lane, repeated for every stretch by the instanced attributes of the strip. */
export function createDustGeometry(lane) {
  const puffs = createPuffs(PLACES[lane]);
  const corners = puffs.flatMap(() => [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]);
  const index = puffs.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((corner) => i * 4 + corner));
  const geometry = new THREE.BufferGeometry().setIndex(index).setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  for (const [name, { length: size }] of Object.entries(puffs[0])) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(puffs.flatMap((puff) => [0, 1, 2, 3].flatMap(() => puff[name])), size));
  }
  return geometry;
}

/** Dust that shoots out of the ground where it tears. */
export const createDustMaterial = (uniforms) =>
  new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, fog: true });
