import * as THREE from 'three';
import { createRandom } from '../core/math.js';

const NOISE_SIZE = 256;
export const SIGN_ROWS = 8;
const SIGN_WORDS = ['HOTEL', 'NOODLES', '24 HOUR', 'PARKING', 'PHARMACY', 'ARCADE', 'METRO', 'LIQUOR'];

function valueNoise(random, cells) {
  const lattice = Float32Array.from({ length: cells * cells }, random);
  const at = (x, y) => lattice[(y % cells) * cells + (x % cells)];
  return (u, v) => {
    const x = u * cells;
    const y = v * cells;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = (x - x0) ** 2 * (3 - 2 * (x - x0));
    const fy = (y - y0) ** 2 * (3 - 2 * (y - y0));
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
    const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
    return top + (bottom - top) * fy;
  };
}

function fbm(random, baseCells) {
  const octaves = [0, 1, 2, 3].map((i) => valueNoise(random, baseCells << i));
  return (u, v) => octaves.reduce((sum, noise, i) => sum + noise(u, v) / 2 ** (i + 1), 0) / 0.9375;
}

function cellEdges(random, cells) {
  const points = Array.from({ length: cells * cells }, () => [random(), random()]);
  return (u, v) => {
    const x = u * cells;
    const y = v * cells;
    let first = 9;
    let second = 9;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = Math.floor(x) + dx;
        const cy = Math.floor(y) + dy;
        const [px, py] = points[((cy + cells) % cells) * cells + ((cx + cells) % cells)];
        const distance = Math.hypot(cx + px - x, cy + py - y);
        if (distance < first) [first, second] = [distance, first];
        else if (distance < second) second = distance;
      }
    }
    return second - first;
  };
}

const finishNoise = (texture, anisotropy) => {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
};

/** Tileable: r, g = two soft noises, b = grain, a = crack web (dark on the lines). */
export function createNoiseTexture(anisotropy) {
  const random = createRandom(91);
  const soft = fbm(random, 4);
  const other = fbm(random, 8);
  const grain = valueNoise(random, 128);
  const cracks = cellEdges(random, 7);
  const warp = fbm(random, 16);
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
  for (let y = 0; y < NOISE_SIZE; y++) {
    for (let x = 0; x < NOISE_SIZE; x++) {
      const u = x / NOISE_SIZE;
      const v = y / NOISE_SIZE;
      const bend = (warp(u, v) - 0.5) * 0.12;
      const edge = cracks((u + bend + 1) % 1, (v - bend + 1) % 1);
      data.set(
        [soft(u, v) * 255, other(u, v) * 255, grain(u, v) * 255, Math.min(1, edge * 9) * 255],
        (y * NOISE_SIZE + x) * 4,
      );
    }
  }
  return finishNoise(new THREE.DataTexture(data, NOISE_SIZE, NOISE_SIZE), anisotropy);
}

const createCanvas = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d', { willReadFrequently: true });
};

/**
 * Tileable water slope: rg = surface tilt from many crossing waves, so reflections break
 * into clean ripples instead of noise blotches.
 */
export function createRippleTexture(anisotropy) {
  const random = createRandom(7);
  const waves = Array.from({ length: 22 }, () => {
    const cycles = 2 + Math.floor(random() ** 1.5 * 13);
    const angle = random() * Math.PI * 2;
    return { kx: Math.round(Math.cos(angle) * cycles), ky: Math.round(Math.sin(angle) * cycles), phase: random() * 6.28 };
  });
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let slopeX = 0;
      let slopeY = 0;
      for (const { kx, ky, phase } of waves) {
        const slope = Math.cos(((kx * x + ky * y) / size) * Math.PI * 2 + phase) / Math.sqrt(Math.hypot(kx, ky) + 1);
        slopeX += slope * kx;
        slopeY += slope * ky;
      }
      data.set([128 + slopeX * 6, 128 + slopeY * 6, 0, 255], (y * size + x) * 4);
    }
  }
  return finishNoise(new THREE.DataTexture(data, size, size), anisotropy);
}

/** One neon word per row, white on black. */
export function createSignTexture({ textureScale, anisotropy }) {
  const context = createCanvas(512 * textureScale, 64 * SIGN_ROWS * textureScale);
  context.scale(textureScale, textureScale);
  context.fillStyle = '#000';
  context.fillRect(0, 0, 512, 64 * SIGN_ROWS);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = 'bold 46px sans-serif';
  context.lineWidth = 4;
  SIGN_WORDS.forEach((word, row) => {
    const middle = row * 64 + 32;
    context.strokeStyle = '#888';
    context.strokeRect(6, middle - 27, 500, 54);
    context.shadowColor = '#fff';
    context.shadowBlur = 5 * textureScale;
    context.fillStyle = '#fff';
    context.fillText(word, 256, middle + 2, 470);
    context.shadowBlur = 0;
  });
  const texture = new THREE.CanvasTexture(context.canvas);
  texture.anisotropy = anisotropy;
  return texture;
}
