import * as THREE from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';

const TRANSCODER = `https://cdn.jsdelivr.net/npm/three@0.${THREE.REVISION}.0/examples/jsm/libs/basis/`;

export function createTextureReader(renderer) {
  const reader = new KTX2Loader().setTranscoderPath(TRANSCODER).detectSupport(renderer);
  // A texture array needs one format for all its layers, so do not let each file pick its own.
  const { workerConfig } = reader;
  if (workerConfig.bptcSupported) Object.assign(workerConfig, { astcSupported: false, etc1Supported: false, etc2Supported: false });
  else if (workerConfig.etc2Supported) workerConfig.astcSupported = false;
  return reader;
}

export function halveTexture(texture) {
  if (texture.mipmaps.length < 2) return;
  texture.mipmaps.shift();
  const { width, height } = texture.mipmaps[0];
  texture.image = { ...texture.image, width, height };
}

function joinBytes(parts) {
  const joined = new Uint8Array(parts.reduce((total, part) => total + part.byteLength, 0));
  let offset = 0;
  for (const part of parts) {
    joined.set(new Uint8Array(part.buffer, part.byteOffset, part.byteLength), offset);
    offset += part.byteLength;
  }
  return joined;
}

/** One texture array with a layer per texture, at the size of the smallest one. */
export function stackTextures(textures) {
  const width = Math.min(...textures.map(({ image }) => image.width));
  const chains = textures.map(({ mipmaps }) => mipmaps.slice(mipmaps.findIndex((mip) => mip.width === width)));
  const mipmaps = chains[0].map((mip, level) => ({
    width: mip.width,
    height: mip.height,
    data: joinBytes(chains.map((chain) => chain[level].data)),
  }));
  const [first] = textures;
  const stack = new THREE.CompressedArrayTexture(mipmaps, width, mipmaps[0].height, textures.length, first.format, first.type);
  for (const setting of ['colorSpace', 'wrapS', 'wrapT', 'minFilter', 'magFilter', 'anisotropy']) stack[setting] = first[setting];
  stack.needsUpdate = true;
  return stack;
}
