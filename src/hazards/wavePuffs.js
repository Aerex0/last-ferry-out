import * as THREE from 'three';
import { ROAD } from '../config.js';
import { createRandom, lerp, smoothstep } from '../core/math.js';
import { puffFragment } from './dustShader.js';
import { puffVertex } from './waveShaders.js';

const TONGUES = 56;
const WISPS = 18;
const CAPACITY = TONGUES + WISPS;
/** Metres the dust along the pavements runs ahead of the collapse. */
const AHEAD = 52;

/** Loose dust in one draw: what runs ahead along the pavements, and wisps that pass the car. */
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
  const centre = attribute('centre', 4);
  const look = attribute('look', 2);

  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: puffVertex,
      fragmentShader: puffFragment(0.4),
      transparent: true,
      depthWrite: false,
      fog: true,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;

  const random = createRandom(123);
  const seeds = (count) =>
    Array.from({ length: count }, () => ({ a: random(), b: random(), c: random(), d: random() }));
  const tongues = seeds(TONGUES);
  const wisps = seeds(WISPS);
  const position = new THREE.Vector3();
  let count = 0;

  const put = (s, x, y, size, seed, alpha) => {
    track.toWorld(s, x, y, position);
    centre.setXYZW(count, position.x, position.y, position.z, size);
    look.setXY(count, seed, alpha);
    count += 1;
  };

  const addTongues = (waveS, time, enclosed) => {
    const spread = lerp(9, 0.8, enclosed);
    const grown = lerp(1, 0.5, enclosed);
    for (let i = 0; i < TONGUES; i++) {
      const { a, b, c, d } = tongues[i];
      const phase = (a + time * (0.22 + b * 0.2)) % 1;
      const side = i % 2 ? 1 : -1;
      const size = lerp(9, 4, phase) * (0.7 + d * 0.6) * grown;
      put(
        waveS - 4 + phase * AHEAD,
        side * (ROAD.halfWidth + 0.6 + c * spread * (1 - 0.5 * phase)),
        size * lerp(0.3, 0.16, phase),
        size,
        d,
        0.9 * (1 - phase) * Math.min(1, phase * 9),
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
      );
    }
  };

  return {
    mesh,

    update(player, wave, time, enclosed, wallInView) {
      count = 0;
      const near = smoothstep(0.2, 0.75, wave.proximity);
      if (wallInView || near > 0) addTongues(wave.s, time, enclosed);
      if (near > 0) addWisps(player.s, time, near);
      geometry.instanceCount = count;
      mesh.visible = count > 0;
      centre.needsUpdate = look.needsUpdate = true;
    },
  };
}
