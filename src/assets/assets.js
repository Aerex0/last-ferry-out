import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { download, listFiles } from './download.js';
import { GROUPS } from './groups.js';
import { DECALS, FACADES, MODELS, SKIES, SURFACES } from './manifest.js';
import { createTextureReader, halveTexture, stackTextures } from './textures.js';

const ROOT = new URL('../../assets/', import.meta.url);

const SECTIONS = { surfaces: SURFACES, decals: DECALS, facades: FACADES, skies: SKIES, models: MODELS };

function pick(options, name, kind) {
  if (!Object.hasOwn(options, name)) throw new Error(`There is no "${name}" among the ${kind}`);
  return options[name];
}
const entryOf = (section, name) => pick(SECTIONS[section], name, section);
const entriesOf = (group) =>
  Object.entries(pick(GROUPS, group, 'asset groups')).flatMap(([section, names]) => names.map((name) => entryOf(section, name)));

/** Keeps rust brown on painted models: only the paint takes the colour of the material and of the instance. */
function tintPaintOnly(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    diffuseColor.rgb = mix(sampledDiffuseColor.rgb, diffuseColor.rgb, smoothstep(0.0, 0.6, texture2D(aoMap, vAoMapUv).a));`);
}

/**
 * Photo-scanned textures, skies and models. `load` a group, then ask for the things in it by name.
 * Asking for a texture uploads it, so do that while loading and never during play.
 * onProgress(share, group): how much of the group that is loading now has arrived, from 0 to 1.
 */
export function createAssets({ renderer, quality, onProgress = () => {} }) {
  const modelReader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const isFull = quality.level === 'high';
  const anisotropy = Math.min(isFull ? 16 : 4, renderer.capabilities.getMaxAnisotropy());
  const loaded = new Map();

  const prepareTexture = (texture) => {
    if (!isFull) halveTexture(texture);
    texture.anisotropy = anisotropy;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    return texture;
  };

  const readTexture = (textureReader, buffer) =>
    new Promise((resolve, reject) => textureReader.parse(buffer, resolve, reject)).then(prepareTexture);

  const readModel = async (buffer) => {
    const { scene } = await modelReader.parseAsync(buffer, '');
    return scene.children.map(({ geometry }) => ({ geometry, triangles: geometry.index.count / 3 }));
  };

  const loadGroup = async (group) => {
    const files = listFiles(entriesOf(group)).filter(({ url }) => !loaded.has(url));
    const total = files.reduce((sum, { bytes }) => sum + bytes, 0) * 2;
    let done = 0;
    const advance = (bytes) => {
      done += bytes;
      onProgress(Math.min(1, done / total), group);
    };
    const textureReader = createTextureReader(renderer);
    const results = await Promise.allSettled(files.map(async ({ url, bytes }) => {
      const buffer = await download(new URL(url, ROOT), advance);
      try {
        loaded.set(url, await (url.endsWith('.glb') ? readModel(buffer) : readTexture(textureReader, buffer)));
      } catch (error) {
        throw new Error(`Could not read assets/${url}: ${error.message ?? error}`, { cause: error });
      }
      advance(bytes);
    }));
    textureReader.dispose();
    const failure = results.find(({ status }) => status === 'rejected');
    if (failure) throw failure.reason;
    onProgress(1, group);
  };

  let queue = Promise.resolve();

  /** Fetches one group, or all of them. Calls take turns in the order they were made. After a failure, ask again to fetch what is missing. */
  const load = (group) => {
    const groups = group ? [group] : Object.keys(GROUPS);
    const turn = groups.reduce((previous, name) => previous.then(() => loadGroup(name)), queue);
    queue = turn.catch(() => {});
    return turn;
  };

  const upload = (texture) => {
    renderer.initTexture(texture);
    return texture;
  };
  const fileOf = ({ url }) => {
    if (!loaded.has(url)) throw new Error(`assets/${url} is not loaded: wait for load() of a group that has it`);
    return loaded.get(url);
  };
  const withTextures = (entry) =>
    Object.fromEntries(Object.entries(entry).map(([key, value]) => [key, value.url ? upload(fileOf(value)) : value]));

  /**
   * Several entries as texture arrays, one layer each in the given order, so that one shader can use them all.
   * Layers get the size of the smallest one, so keep the 2048 pixel surfaces in an array of their own.
   */
  const withArrays = (entries) =>
    Object.fromEntries(Object.entries(entries[0]).map(([key, { url }]) => {
      const values = entries.map((entry) => entry[key]);
      return [key, url ? upload(stackTextures(values.map(fileOf))) : values];
    }));

  const surface = (name) => withTextures(entryOf('surfaces', name));
  const surfaceArray = (names) => withArrays(names.map((name) => entryOf('surfaces', name)));
  const facade = (name) => withTextures(entryOf('facades', name));
  const facadeArray = (names) => withArrays(names.map((name) => entryOf('facades', name)));
  const decal = (name) => withTextures(entryOf('decals', name));

  const sky = (name) => {
    const { background, lighting, ...rest } = withTextures(entryOf('skies', name));
    for (const texture of [background, lighting]) {
      texture.mapping = THREE.EquirectangularReflectionMapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
    }
    return { background, lighting, ...rest };
  };

  const materials = new Map();
  const materialOf = ({ map, normalMap, ormMap, cutout, doubleSided, painted }) => {
    if (!materials.has(map)) {
      const material = new THREE.MeshStandardMaterial({
        map, normalMap, aoMap: ormMap, roughnessMap: ormMap, metalnessMap: ormMap, metalness: 1,
        alphaTest: cutout ? 0.5 : 0, side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
      });
      if (painted) material.onBeforeCompile = tintPaintOnly;
      materials.set(map, material);
    }
    return materials.get(map);
  };

  /** Levels of detail from fine to coarse and the material they share, also with other parts of the same kit. */
  const model = (name) => {
    const { file, ...entry } = entryOf('models', name);
    const textured = withTextures(entry);
    return { lods: fileOf(file), material: materialOf(textured), ...textured };
  };

  return { load, surface, surfaceArray, facade, facadeArray, decal, sky, model };
}
