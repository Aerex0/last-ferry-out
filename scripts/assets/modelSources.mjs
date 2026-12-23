import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { merge, transform } from './geometry.mjs';
import { openGltf } from './gltf.mjs';
import { createImage, decode, pack, paste } from './image.mjs';
import { readOriginal } from './originals.mjs';
import { loadOrm, occlusionOf, openTextureSet } from './textureSets.mjs';

const METRES_PER_CENTIMETRE = 0.01;

// The files name textures on their author's disk; they are loaded separately.
const withoutTextures = new THREE.LoadingManager();
withoutTextures.addHandler(/./, { setPath() {}, load: () => new THREE.Texture() });

/** A scan with one set of textures, in centimetres. */
async function openScan(id, size, { lod = 0 }) {
  const name = id.split('/').pop();
  const set = openTextureSet(`pbrpx/${id}`, `${Math.max(1024, ...size) / 1024}K`, lod);
  const [bytes, colour, normal, orm] = await Promise.all([
    readOriginal(`pbrpx/${id}/${name}_LOD${lod}.fbx`), set.load('colour', size), set.load('normal', size), loadOrm(set, size, { height: false }),
  ]);
  const group = new FBXLoader(withoutTextures).parse(new Uint8Array(bytes).buffer, '');
  group.updateMatrixWorld(true);
  const parts = [];
  group.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const geometry = mergeVertices(mesh.geometry.applyMatrix4(mesh.matrixWorld));
    const { position, uv, normal: direction } = geometry.attributes;
    parts.push({
      indices: geometry.index.array,
      position: position.array.map((value) => value * METRES_PER_CENTIMETRE),
      normal: direction.array,
      uv: uv.array,
    });
  });
  return { geometry: merge(parts), colour, normal, orm };
}

/** The wanted parts of a glTF model. Texture sets of several materials end up next to each other in one. */
async function openKit(id, size, { parts = /./, without = /^$/, offsets = {} }) {
  const document = await openGltf(id, `${Math.max(1024, ...size) / 1024}k`);
  const materials = [];
  const pieces = [];
  for (const node of document.getRoot().listNodes()) {
    if (!node.getMesh() || !parts.test(node.getName())) continue;
    const matrix = node.getWorldMatrix();
    (offsets[node.getName()] ?? []).forEach((offset, axis) => { matrix[12 + axis] += offset; });
    for (const primitive of node.getMesh().listPrimitives()) {
      const material = primitive.getMaterial();
      if (without.test(material.getName())) continue;
      const image = material.getBaseColorTexture();
      if (!materials.some((known) => known.getBaseColorTexture() === image)) materials.push(material);
      const column = materials.findIndex((known) => known.getBaseColorTexture() === image);
      const position = primitive.getAttribute('POSITION').getArray();
      pieces.push({
        column,
        indices: primitive.getIndices().getArray(),
        position: transform(position, matrix, false),
        normal: transform(primitive.getAttribute('NORMAL').getArray(), matrix, true),
        uv: primitive.getAttribute('TEXCOORD_0').getArray(),
      });
    }
  }
  if (pieces.length === 0) throw new Error(`${id} has no such parts`);
  for (const piece of pieces) piece.uv = piece.uv.map((value, i) => (i % 2 ? 1 - value : (value + piece.column) / materials.length));
  const load = async (get) => {
    const images = await Promise.all(materials.map((material) => decode(get(material).getImage(), size)));
    const row = createImage(size[0] * images.length, size[1]);
    images.forEach((image, column) => paste(row, image, [size[0] * column, 0]));
    return row;
  };
  const [colour, normal, packed] = await Promise.all([
    load((material) => material.getBaseColorTexture()),
    load((material) => material.getNormalTexture()),
    load((material) => material.getMetallicRoughnessTexture()),
  ]);
  const orm = pack([occlusionOf(packed), { image: packed, channel: 1 }, { image: packed, channel: 2 }, 255], [packed.width, packed.height]);
  return { geometry: merge(pieces), colour, normal, orm };
}

export function openModel({ from, pixels = 1024, ...recipe }) {
  const [library, ...id] = from.split('/');
  const size = [pixels, pixels];
  return (library === 'pbrpx' ? openScan : openKit)(id.join('/'), size, recipe);
}
