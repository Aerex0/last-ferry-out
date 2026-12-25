import * as THREE from 'three';
import { clamp, createRandom, lerp, smoothstep } from '../../core/math.js';

const WIDTH = 896;
const HEIGHT = 200;
/** How much further the picture spreads along the horizon than it reaches up. */
const SPREAD = 4.5;
const CELLS = 64;
/** Billows across the height of the picture, and those that sit on them: how large, and how far they bulge. */
const HEADS = 1.7;
const KINDS = [[1, 1], [0.47, 0.42], [0.21, 0.13], [0.1, 0.035]];
/** Where the light comes from: the left, a little above and before the cloud. */
const LIGHT = [-0.66, 0.42, 0.62];

/** Round heads crowded together: 1 in the middle of one, 0 where neighbours meet. */
function createHeads(random) {
  const centres = Float32Array.from({ length: CELLS * CELLS * 2 }, random);
  const mask = CELLS - 1;
  return (x, y) => {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    let nearest = 1;
    for (let row = cy - 1; row <= cy + 1; row++) {
      for (let column = cx - 1; column <= cx + 1; column++) {
        const i = ((row & mask) * CELLS + (column & mask)) * 2;
        const dx = column + centres[i] - x;
        const dy = row + centres[i + 1] - y;
        const distance = dx * dx + dy * dy;
        if (distance < nearest) nearest = distance;
      }
    }
    return 1 - nearest;
  };
}

/** How far the cloud bulges at every pixel. Large billows stand out in some places, the smaller ones on them in others. */
function createBulges(random) {
  const heads = createHeads(random);
  const bulges = new Float32Array(WIDTH * HEIGHT);
  for (let row = 0; row < HEIGHT; row++) {
    for (let column = 0; column < WIDTH; column++) {
      const x = (column / HEIGHT) * HEADS;
      const y = (row / HEIGHT) * HEADS;
      const bent = heads(x * 0.6 + 31, y * 0.6) * 0.5;
      const large = 0.5 + 0.5 * Math.sin(x * 1.7 + 0.8) * Math.cos(y * 2.3 + x * 0.6);
      let bulge = 0;
      KINDS.forEach(([size, share], i) => {
        const weight = i ? 1.5 - large : 0.65 + 0.5 * large;
        bulge += heads((x + bent) / size + size * 37, (y - bent * 0.5) / size) * share * weight;
      });
      bulges[row * WIDTH + column] = bulge;
    }
  }
  return bulges;
}

/** The smaller of two numbers, without a corner where they meet. */
const blendedMin = (a, b, blend) => {
  const share = clamp(0.5 + (0.5 * (b - a)) / blend, 0, 1);
  return lerp(b, a, share) - blend * share * (1 - share);
};

/** How far inside the wall of sand a smooth place lies, in heights of the picture: the front stands nearly upright, the crest climbs behind it. */
function depthInside(x, y) {
  const front = 0.27 - 0.07 * smoothstep(0, 0.4, y) + 0.04 * Math.sin(y * 9);
  const crest = 0.6 + 0.24 * smoothstep(0.3, 1.7, x) - 0.3 * smoothstep(2.8, 4.5, x) + 0.045 * Math.sin(x * 5.1 + 2.2);
  return blendedMin(crest - y, x - front, 0.3);
}

/**
 * A wall of blowing sand seen from the side: red is the light on it, alpha how thick it is. Its front is on
 * the left (u 0) and the cloud stretches away to the right.
 */
export function createStormTexture() {
  const bulges = createBulges(createRandom(57));
  const at = (column, row) => bulges[clamp(row, 0, HEIGHT - 1) * WIDTH + clamp(column, 0, WIDTH - 1)];
  const steep = HEIGHT / 11;
  const data = new Uint8Array(WIDTH * HEIGHT * 4);
  for (let row = 0; row < HEIGHT; row++) {
    for (let column = 0; column < WIDTH; column++) {
      const [x, y] = [(column / WIDTH) * SPREAD, row / HEIGHT];
      const bulge = at(column, row);
      const leanX = (at(column - 1, row) - at(column + 1, row)) * steep;
      const leanY = (at(column, row - 1) - at(column, row + 1)) * steep;
      const facing = clamp((leanX * LIGHT[0] + leanY * LIGHT[1] + LIGHT[2]) / Math.hypot(leanX, leanY, 1), 0, 1);
      const inside = depthInside(x, y) + (bulge - 1.05) * 0.24;
      const lit = (0.1 + 0.9 * facing) * lerp(0.3, 1, smoothstep(0.35, 1.3, bulge)) * lerp(1, 0.55, smoothstep(0, 0.7, inside)) * lerp(1, 0.8, x / SPREAD);
      const pixel = (row * WIDTH + column) * 4;
      data[pixel] = lit * 255;
      data[pixel + 3] = smoothstep(-0.02, 0.09, inside) * 255;
    }
  }
  const texture = new THREE.DataTexture(data, WIDTH, HEIGHT);
  texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
