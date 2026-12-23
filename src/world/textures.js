import * as THREE from 'three';
import { createRandom } from '../core/math.js';

const NOISE_SIZE = 256;
const FACADE_SIZE = 256;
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

/** Tileable: r, g = two soft noises, b = grain, a = crack web (dark on the lines). */
export function createNoiseTexture() {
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
  const texture = new THREE.DataTexture(data, NOISE_SIZE, NOISE_SIZE);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

const createCanvas = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d', { willReadFrequently: true });
};

// Each style paints one 64 px cell (one window bay by one floor): wall first, then glass rectangles.
const FACADE_STYLES = [
  { wall: '#8d99a6', glass: '#3a5268', panes: [[2, 3, 29, 52], [33, 3, 29, 52]] },
  { wall: '#b0a596', glass: '#26303a', panes: [[14, 12, 36, 38]] },
  { wall: '#9c9a94', glass: '#2c3d46', panes: [[0, 20, 64, 30]] },
  { wall: '#7d5a4c', glass: '#1d242c', panes: [[8, 10, 18, 44], [38, 10, 18, 44]] },
];

function paintFacade(style, random) {
  const color = createCanvas(FACADE_SIZE, FACADE_SIZE);
  const mask = createCanvas(FACADE_SIZE, FACADE_SIZE);
  color.fillStyle = style.wall;
  color.fillRect(0, 0, FACADE_SIZE, FACADE_SIZE);
  mask.fillStyle = '#000';
  mask.fillRect(0, 0, FACADE_SIZE, FACADE_SIZE);
  for (let y = 0; y < FACADE_SIZE; y += 64) {
    color.fillStyle = 'rgba(0,0,0,0.35)';
    color.fillRect(0, y + 60, FACADE_SIZE, 4);
    for (let x = 0; x < FACADE_SIZE; x += 64) {
      for (const [px, py, width, height] of style.panes) {
        color.fillStyle = 'rgba(10,12,16,0.7)';
        color.fillRect(x + px - 2, y + py - 2, width + 4, height + 4);
        color.fillStyle = style.glass;
        color.fillRect(x + px, y + py, width, height);
        color.fillStyle = `rgba(190,215,235,${random() * 0.22})`;
        color.fillRect(x + px, y + py, width, height * (0.2 + random() * 0.6));
        mask.fillStyle = random() < 0.07 ? '#222' : '#fff';
        mask.fillRect(x + px, y + py, width, height);
      }
    }
  }
  for (let i = 0; i < 90; i++) {
    color.fillStyle = `rgba(20,18,16,${random() * 0.18})`;
    color.fillRect(random() * FACADE_SIZE, random() * FACADE_SIZE, 1 + random() * 5, 10 + random() * 60);
  }
  return [color, mask].map((context) => context.getImageData(0, 0, FACADE_SIZE, FACADE_SIZE).data);
}

/** Layered facade atlas: rgb = albedo, a = glass. */
export function createFacadeTexture() {
  const random = createRandom(17);
  const layerBytes = FACADE_SIZE * FACADE_SIZE * 4;
  const data = new Uint8Array(layerBytes * FACADE_STYLES.length);
  FACADE_STYLES.forEach((style, layer) => {
    const [color, mask] = paintFacade(style, random);
    const offset = layer * layerBytes;
    data.set(color, offset);
    for (let i = 3; i < layerBytes; i += 4) data[offset + i] = mask[i - 3];
  });
  const texture = new THREE.DataArrayTexture(data, FACADE_SIZE, FACADE_SIZE, FACADE_STYLES.length);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** One neon word per row, white on black. */
export function createSignTexture() {
  const context = createCanvas(512, 64 * SIGN_ROWS);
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
    context.shadowBlur = 8;
    context.fillStyle = '#fff';
    context.fillText(word, 256, middle + 2, 470);
    context.shadowBlur = 0;
  });
  const texture = new THREE.CanvasTexture(context.canvas);
  texture.anisotropy = 4;
  return texture;
}
