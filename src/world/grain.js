import * as THREE from 'three';
import { createRandom } from '../core/math.js';

const STONES = 72;

/** Height field of gravel bound in tar: rounded stones of mixed size with fine grit on top. */
function createHeights(size) {
  const random = createRandom(53);
  const heights = new Float32Array(size * size);
  const cell = size / STONES;
  for (let row = 0; row < STONES; row++) {
    for (let column = 0; column < STONES; column++) {
      const [cx, cy] = [(column + random()) * cell, (row + random()) * cell];
      const radius = cell * (0.3 + random() * 0.55);
      const top = 0.35 + random() * 0.65;
      const [stretch, turn] = [0.7 + random() * 0.6, random() * Math.PI];
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      const reach = Math.ceil(radius * 1.45);
      for (let y = Math.floor(cy) - reach; y <= cy + reach; y++) {
        for (let x = Math.floor(cx) - reach; x <= cx + reach; x++) {
          const [dx, dy] = [x - cx, y - cy];
          const distance = Math.hypot((dx * cos + dy * sin) * stretch, (dy * cos - dx * sin) / stretch) / radius;
          if (distance >= 1) continue;
          const at = ((y + size) % size) * size + ((x + size) % size);
          heights[at] = Math.max(heights[at], top * Math.sqrt(1 - distance * distance));
        }
      }
    }
  }
  for (let i = 0; i < heights.length; i++) heights[i] = heights[i] * 0.86 + random() * 0.14;
  return heights;
}

/** Tileable close-up surface: rg = slope, b = height. Mipmaps flatten it to a neutral 0.5 slope far away. */
export function createGrainTexture(size, anisotropy) {
  const heights = createHeights(size);
  const data = new Uint8Array(size * size * 4);
  const steepness = (size / 1024) * 150;
  for (let y = 0; y < size; y++) {
    const [above, below] = [((y + size - 1) % size) * size, ((y + 1) % size) * size];
    for (let x = 0; x < size; x++) {
      const at = y * size + x;
      const across = heights[y * size + ((x + 1) % size)] - heights[y * size + ((x + size - 1) % size)];
      const along = heights[below + x] - heights[above + x];
      data[at * 4] = Math.min(255, Math.max(0, 128 + across * steepness));
      data[at * 4 + 1] = Math.min(255, Math.max(0, 128 + along * steepness));
      data[at * 4 + 2] = heights[at] * 255;
      data[at * 4 + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}
