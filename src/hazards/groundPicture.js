import * as THREE from 'three';
import { lerp } from '../core/math.js';
import { PATTERN } from './groundPlates.js';

/** Pixels across and along the road. */
export const PICTURE = { across: 1024, along: 800 };

const PER_METRE_ACROSS = PICTURE.across / (2 * PATTERN.half);
const PER_METRE_ALONG = PICTURE.along / PATTERN.length;
const wrap = (row) => ((row % PICTURE.along) + PICTURE.along) % PICTURE.along;
const columnAt = (x) => Math.min(PICTURE.across, Math.max(0, Math.round((x + PATTERN.half) * PER_METRE_ACROSS)));

/** 255, one less if the middle of the block lies in the next repeat of the pattern, and two less if in the one before; 0 for what stays. */
const looseness = ({ block, isLoose }) => (isLoose ? 255 - ((Math.floor(block.s / PATTERN.length) + 3) % 3) : 0);

function fillPlate(pixels, plate) {
  const { outline, number, s: middle, block } = plate;
  const colour = [number, Math.floor((middle / PATTERN.length) * 255), block.number, looseness(plate)];
  const rows = outline.map(({ s }) => s * PER_METRE_ALONG);
  for (let row = Math.floor(Math.min(...rows)); row <= Math.max(...rows); row++) {
    const s = (row + 0.5) / PER_METRE_ALONG;
    const borders = outline.flatMap((corner, i) => {
      const next = outline[(i + 1) % outline.length];
      return corner.s <= s === next.s <= s ? [] : [lerp(corner.x, next.x, (s - corner.s) / (next.s - corner.s))];
    }).sort((a, b) => a - b);
    for (let i = 0; i < borders.length; i += 2) {
      for (let column = columnAt(borders[i]); column < columnAt(borders[i + 1]); column++) {
        pixels.set(colour, (wrap(row) * PICTURE.across + column) * 4);
      }
    }
  }
}

/** The pattern of plates as RGBA pixels: number of the plate, its middle along the road, number of its block, and its looseness. */
export function drawPlates(plates) {
  const pixels = new Uint8Array(PICTURE.across * PICTURE.along * 4);
  for (const plate of Object.values(plates).flat()) fillPlate(pixels, plate);
  return pixels;
}

export function createPlatePicture(plates) {
  const texture = new THREE.DataTexture(drawPlates(plates), PICTURE.across, PICTURE.along);
  texture.needsUpdate = true;
  return texture;
}
