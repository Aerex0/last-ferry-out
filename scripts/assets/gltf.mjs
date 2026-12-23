import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { readOriginal } from './originals.mjs';

/** A Poly Haven model with its buffers and textures, read entirely from memory. */
export async function openGltf(id, resolution) {
  const key = (file) => `polyhaven/${id}/${resolution}/${file}`;
  const json = JSON.parse(await readOriginal(key('gltf')));
  const files = [...json.buffers, ...json.images].map(({ uri }) => uri);
  const resources = Object.fromEntries(await Promise.all(files.map(async (uri) => [uri, new Uint8Array(await readOriginal(key(uri)))])));
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).readJSON({ json, resources });
}

/** Arrays of every primitive of one named node, in the node's own space. */
export function partsOf(document, name) {
  const node = document.getRoot().listNodes().find((candidate) => candidate.getName() === name);
  if (!node) throw new Error(`The model has no part called ${name}`);
  return node.getMesh().listPrimitives().map((primitive) => ({
    material: primitive.getMaterial().getName(),
    position: primitive.getAttribute('POSITION').getArray(),
    normal: primitive.getAttribute('NORMAL').getArray(),
    uv: primitive.getAttribute('TEXCOORD_0').getArray(),
    indices: primitive.getIndices().getArray(),
  }));
}
