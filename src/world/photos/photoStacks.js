import * as THREE from 'three';
import { SURFACES } from '../../assets/manifest.js';
import { depthOf, STACKS, zoneOf } from './photoLayers.js';

const FADE_SECONDS = 1.5;
/** Photos that share a layer meet at block borders only down to this many levels above the smallest. */
const UNSAFE_LEVELS = 4;
const COPIED_SETTINGS = ['colorSpace', 'wrapS', 'wrapT', 'minFilter', 'magFilter', 'anisotropy'];

function createEmptyStack(sample, depth, shared) {
  const levels = sample.mipmaps.length - (shared ? UNSAFE_LEVELS : 0);
  const mipmaps = sample.mipmaps.slice(0, levels).map(({ width, height }) => ({ width, height }));
  const stack = new THREE.CompressedArrayTexture(mipmaps, sample.image.width, sample.image.height, depth, sample.format, sample.type);
  for (const setting of COPIED_SETTINGS) stack[setting] = sample[setting];
  stack.source.dataReady = false;
  stack.needsUpdate = true;
  return stack;
}

/** Fills one layer, or a part of it. Three itself can only upload an array as a whole, which takes too long while driving. */
function createLayerWriter(renderer) {
  const gl = renderer.getContext();
  const formats = new THREE.WebGLUtils(gl, renderer.extensions);
  return (stack, photo, { layer, u, v }) => {
    const side = stack.image.width;
    const chain = photo.mipmaps.slice(photo.mipmaps.findIndex(({ width, height }) => Math.max(width, height) <= side));
    const format = formats.convert(stack.format, stack.colorSpace);
    renderer.initTexture(stack);
    renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(stack).__webglTexture);
    stack.mipmaps.forEach((mip, level) => {
      const { width, height, data } = chain[level];
      gl.compressedTexSubImage3D(gl.TEXTURE_2D_ARRAY, level, u * mip.width, v * mip.height, layer, width, height, 1, format, data);
    });
    renderer.state.unbindTexture();
  };
}

const flatColour = (name) => new THREE.Vector4(...(SURFACES[name]?.mean ?? [0.2, 0.2, 0.2]), 0);

/**
 * Shader uniforms for every stack: uRoadColour, uRoadNormal, uRoadOrm and uRoadMean, and so on. A layer whose photo has
 * not arrived shows its mean colour: uRoadMean[layer] holds that colour, if the photo has one, and how far it has faded in.
 */
export function createPhotoStacks({ renderer, assets, arrivals }) {
  const write = createLayerWriter(renderer);
  const uniforms = {};
  const fading = new Set();

  for (const [name, { kind, sample, shared, places }] of Object.entries(STACKS)) {
    const photo = assets[kind](sample);
    const depth = depthOf(STACKS[name]);
    const stacks = { map: createEmptyStack(photo.map, depth, shared), normalMap: createEmptyStack(photo.normalMap, depth, shared) };
    if (!shared) stacks.ormMap = createEmptyStack(photo.ormMap, depth, shared);
    const means = places.map((place) => flatColour(place.name)).slice(0, depth);
    Object.assign(uniforms, { [`u${name}Colour`]: { value: stacks.map }, [`u${name}Normal`]: { value: stacks.normalMap }, [`u${name}Orm`]: { value: stacks.ormMap ?? null }, [`u${name}Mean`]: { value: means } });

    for (const place of places) {
      arrivals.when(zoneOf(`${kind}s`, place.name), () => {
        const arrived = assets[kind](place.name);
        for (const [key, stack] of Object.entries(stacks)) write(stack, arrived[key], place);
        for (const key of ['map', 'normalMap', 'ormMap']) arrived[key].dispose();
        fading.add(means[place.layer]);
      });
    }
  }
  for (const mean of fading) mean.w = 1;
  fading.clear();

  const fade = (dt) => {
    for (const mean of fading) {
      mean.w = Math.min(1, mean.w + dt / FADE_SECONDS);
      if (mean.w === 1) fading.delete(mean);
    }
  };

  return { uniforms, fade };
}
