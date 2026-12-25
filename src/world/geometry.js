import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SURFACES } from '../assets/manifest.js';
import { STACKS } from './photos/photoLayers.js';

const LAYERS = Object.fromEntries(STACKS.Surface.places.map(({ name, layer }) => [name, layer]));
const colour = new THREE.Color();

/** The look of a photographed surface in its own colours, `gain` times as bright. */
export const natural = (photo, gain = 1) => ({ photo, hex: new THREE.Color(...SURFACES[photo].mean).multiplyScalar(gain) });

/**
 * Gives the vertices `from` to `to` one look: a colour, or { hex, photo, gloss, glow } for its average colour, the
 * photographed surface that gives it grain, how polished it is and how bright it shines.
 */
export function cover({ color, aGlow, aSkin }, from, to, look) {
  const { hex = look, photo = 'metal', gloss = 0, glow = 0 } = look;
  colour.set(hex);
  for (let i = from; i < to; i++) {
    colour.toArray(color.array, i * 3);
    aGlow.setX(i, glow);
    aSkin.setXY(i, LAYERS[photo], gloss);
  }
}

/** Bakes a look into a geometry so props can be merged into one draw call. `glow` adds to the look or replaces its own. */
export function paint(geometry, look, glow) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute('uv');
  const { count } = flat.attributes.position;
  for (const [name, size] of [['color', 3], ['aGlow', 1], ['aSkin', 2]]) flat.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size), size));
  cover(flat.attributes, 0, count, glow === undefined ? look : { ...(look.hex === undefined ? { hex: look } : look), glow });
  return flat;
}

export const box = (width, height, depth, x, y, z, look, glow) =>
  paint(new THREE.BoxGeometry(width, height, depth).translate(x, y, z), look, glow);

export const merge = (parts) => mergeGeometries(parts);
