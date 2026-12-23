import * as THREE from 'three';
import { createRandom, lerp } from '../core/math.js';

const SIZE = 128;
const OCTAVES = [8, 16, 32, 64];

/** Tileable fractal value noise, so dust shaders need one texture fetch instead of per-pixel noise. */
export function createNoiseTexture() {
  const random = createRandom(99);
  const grids = OCTAVES.map((cells) => Array.from({ length: cells * cells }, random));
  const ease = (t) => t * t * (3 - 2 * t);
  const sample = (grid, cells, u, v) => {
    const x = u * cells;
    const y = v * cells;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const at = (i, j) => grid[(j % cells) * cells + (i % cells)];
    const tx = ease(x - x0);
    return lerp(
      lerp(at(x0, y0), at(x0 + 1, y0), tx),
      lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), tx),
      ease(y - y0),
    );
  };
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const u = (i % SIZE) / SIZE;
    const v = Math.floor(i / SIZE) / SIZE;
    let value = 0;
    OCTAVES.forEach((cells, octave) => {
      value += sample(grids[octave], cells, u, v) * 0.5 ** (octave + 1);
    });
    data.fill(Math.round((value / 0.9375) * 255), i * 4, i * 4 + 4);
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
