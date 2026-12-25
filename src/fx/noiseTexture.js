import * as THREE from 'three';
import { createRandom, lerp } from '../core/math.js';

const SIZE = 256;
const OCTAVES = [8, 16, 32, 64, 128];

const ease = (t) => t * t * (3 - 2 * t);

function sampleGrid(grid, cells, u, v) {
  const x = u * cells;
  const y = v * cells;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const at = (i, j) => grid[(j % cells) * cells + (i % cells)];
  const tx = ease(x - x0);
  return lerp(lerp(at(x0, y0), at(x0 + 1, y0), tx), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), tx), ease(y - y0));
}

function fractalHeights() {
  const random = createRandom(99);
  const grids = OCTAVES.map((cells) => Array.from({ length: cells * cells }, random));
  const total = OCTAVES.reduce((sum, _, octave) => sum + 0.5 ** (octave + 1), 0);
  return Float32Array.from({ length: SIZE * SIZE }, (_, i) => {
    let height = 0;
    for (let octave = 0; octave < OCTAVES.length; octave++) {
      height += sampleGrid(grids[octave], OCTAVES[octave], (i % SIZE) / SIZE, Math.floor(i / SIZE) / SIZE) * 0.5 ** (octave + 1);
    }
    return height / total;
  });
}

/** Tileable texture of SIZE by SIZE heights in 0..1: r is the height, g and b its slopes. */
function textureOf(heights, steepness) {
  const at = (x, y) => heights[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
  const data = new Uint8Array(SIZE * SIZE * 4);
  const byte = (value) => Math.max(0, Math.min(255, Math.round(value * 255)));
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const slopeX = (at(x + 1, y) - at(x - 1, y)) * steepness;
      const slopeY = (at(x, y + 1) - at(x, y - 1)) * steepness;
      data.set([byte(at(x, y)), byte(0.5 + slopeX * 0.5), byte(0.5 + slopeY * 0.5), 255], (y * SIZE + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Fractal noise, so clouds need one texture fetch per pixel. */
export const createNoiseTexture = () => textureOf(fractalHeights(), 9);

const HEADS = [{ cells: 6, height: 0.58 }, { cells: 13, height: 0.28 }, { cells: 29, height: 0.14 }];
/** How far the heads are bent out of their round shape, in cells. */
const BEND = 0.8;

/** 1 on top of a head, falling to a crease where the next one is nearer. */
function headAt(points, cells, x, y) {
  let nearest = 1;
  for (let row = Math.floor(y) - 1; row <= Math.floor(y) + 1; row++) {
    for (let column = Math.floor(x) - 1; column <= Math.floor(x) + 1; column++) {
      const [px, py] = points[((row + cells) % cells) * cells + ((column + cells) % cells)];
      nearest = Math.min(nearest, (column + px - x) ** 2 + (row + py - y) ** 2);
    }
  }
  return 1 - nearest;
}

/** The round heads of a boiling dust cloud, large ones covered with small ones. */
export function createBillowTexture() {
  const bend = fractalHeights();
  const random = createRandom(7);
  const heights = new Float32Array(SIZE * SIZE);
  for (const { cells, height } of HEADS) {
    const points = Array.from({ length: cells * cells }, () => [random(), random()]);
    for (let i = 0; i < heights.length; i++) {
      const x = i % SIZE;
      const y = Math.floor(i / SIZE);
      const across = bend[i] - 0.5;
      const down = bend[x * SIZE + y] - 0.5;
      heights[i] += height * headAt(points, cells, (x / SIZE) * cells + across * BEND, (y / SIZE) * cells + down * BEND);
    }
  }
  return textureOf(heights, 7);
}
