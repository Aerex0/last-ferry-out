import * as THREE from 'three';
import { ROAD } from '../config.js';
import { createRandom, lerp, smoothstep } from '../core/math.js';
import { puffFragment, puffVertex } from './waveShaders.js';

const WALL = 110;
const TONGUES = 36;
const WISPS = 18;
const CAPACITY = WALL + TONGUES + WISPS;

/** Every billboard of the collapse cloud in one draw: the boiling wall, ground tongues and wisps. */
export function createWavePuffs({ track }, uniforms) {
  const quad = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.attributes.position);
  const attribute = (name, itemSize) => {
    const buffer = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * itemSize), itemSize);
    buffer.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, buffer);
    return buffer;
  };
  const centre = attribute('centre', 3);
  const look = attribute('look', 4);
  const glow = attribute('glow', 1);

  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: puffVertex,
      fragmentShader: puffFragment,
      transparent: true,
      depthWrite: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;

  const random = createRandom(123);
  const seeds = (count) =>
    Array.from({ length: count }, () => ({ a: random(), b: random(), c: random(), d: random() }));
  // Nearest to the player last, so blending is right when seen from the front.
  const wall = seeds(WALL).sort((first, second) => first.c - second.c);
  const tongues = seeds(TONGUES);
  const wisps = seeds(WISPS);
  const position = new THREE.Vector3();
  let count = 0;

  const put = (s, x, y, size, seed, alpha, light, heat) => {
    track.toWorld(s, x, y, position);
    centre.setXYZ(count, position.x, position.y, position.z);
    look.setXYZW(count, size, seed, alpha, light);
    glow.setX(count, heat);
    count += 1;
  };

  const addWall = (waveS, time, enclosed) => {
    const squeeze = 1 - 0.7 * enclosed;
    for (const { a, b, c, d } of wall) {
      const x = (a - 0.5) * 60 * (1 - 0.65 * enclosed);
      const churn = (b + time * (0.03 + d * 0.05)) % 1;
      const height = b ** 1.4;
      const y = (height * 36 + Math.sin(time * 1.3 + d * 20) * 1.5 + 1.5) * squeeze;
      const size = lerp(15, 9, height) * (0.7 + d * 0.6) * (1 - 0.45 * enclosed);
      const heat = Math.max(0, 1 - Math.hypot(x / 17, (y - 3) / 11)) * (c < 0.75 ? 1 : 0.35);
      put(
        waveS + (c - 0.6) * 12 + Math.sin(churn * Math.PI * 2) * 1.5,
        x,
        y,
        size,
        d,
        0.95,
        height * 0.45,
        heat,
      );
    }
  };

  const addTongues = (waveS, time, strength, enclosed) => {
    const edge = enclosed > 0.5 ? ROAD.halfWidth : ROAD.halfWidth + 1.5;
    for (let i = 0; i < TONGUES; i++) {
      const { a, b, c, d } = tongues[i];
      const phase = (a + time * (0.35 + b * 0.3)) % 1;
      const side = i % 2 ? 1 : -1;
      put(
        waveS + phase * 55,
        side * (edge + c * 2.5),
        0.8 + d * 1.5 * (1 - phase),
        lerp(7, 2.5, phase),
        d,
        (1 - phase) * strength,
        0.35,
        phase < 0.25 ? 0.6 : 0,
      );
    }
  };

  const addWisps = (playerS, time, strength) => {
    for (let i = 0; i < WISPS; i++) {
      const { a, b, c, d } = wisps[i];
      const phase = (a + time * (0.7 + b * 0.6)) % 1;
      const side = i % 2 ? 1 : -1;
      put(
        playerS - 22 + phase * 55,
        side * (3.5 + c * 6),
        0.4 + d * 4.5,
        1.5 + b * 3,
        d,
        Math.sin(phase * Math.PI) * 0.5 * strength,
        0.6,
        0,
      );
    }
  };

  return {
    mesh,

    update(player, wave, time, enclosed, wallInView) {
      count = 0;
      if (wallInView) addWall(wave.s, time, enclosed);
      const near = smoothstep(0.2, 0.75, wave.proximity);
      if (near > 0) {
        addTongues(wave.s, time, near, enclosed);
        addWisps(player.s, time, near);
      }
      geometry.instanceCount = count;
      mesh.visible = count > 0;
      centre.needsUpdate = look.needsUpdate = glow.needsUpdate = true;
    },
  };
}
