import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { download, listFiles } from './download.js';
import { GROUPS } from './groups.js';
import { DECALS, FACADES, MODELS, SKIES, SURFACES } from './manifest.js';
import { createTextureReader, stackTextures } from './textures.js';

const ROOT = new URL('../../assets/', import.meta.url);
const SECTIONS = { surfaces: SURFACES, decals: DECALS, facades: FACADES, skies: SKIES, models: MODELS };
/** Milliseconds without a single byte after which a download counts as failed. */
const PATIENCE = 20000;
/** Threads that unpack textures while the player drives; before that all but one of the processor's take part. */
const BACKGROUND_THREADS = 2;
const MOST_THREADS = 8;

function pick(options, name, kind) {
  if (!Object.hasOwn(options, name)) throw new Error(`There is no "${name}" among the ${kind}`);
  return options[name];
}
const entryOf = (section, name) => pick(SECTIONS[section], name, section);
const entriesOf = (group) =>
  Object.entries(pick(GROUPS, group, 'asset groups')).flatMap(([section, names]) => names.map((name) => entryOf(section, name)));

/** Aborts its signal when `renew` has not been called for a while. */
function createWatchdog(milliseconds) {
  const controller = new AbortController();
  const giveUp = () => controller.abort(new Error('the connection stalled'));
  let timer = setTimeout(giveUp, milliseconds);
  return {
    signal: controller.signal,
    renew() {
      clearTimeout(timer);
      timer = setTimeout(giveUp, milliseconds);
    },
    stop: () => clearTimeout(timer),
  };
}

/**
 * Photo-scanned textures, skies and models. `load` a group, then ask for the things in it by name.
 * Medium and low quality fetch the half-size version of every texture that has one.
 */
export function createAssets({ renderer, quality }) {
  const modelReader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const isFull = quality.level === 'high';
  const anisotropy = Math.min(isFull ? 16 : 4, renderer.capabilities.getMaxAnisotropy());
  const loaded = new Map();
  const stacks = new Map();
  let textureReader = null;
  let queue = Promise.resolve();
  let waiting = 0;

  /** The version of a file that this quality uses. */
  const versionOf = ({ url, bytes, small }) =>
    (isFull || !small ? { address: new URL(url, ROOT), length: bytes } : { address: new URL(`small/${url}`, ROOT), length: small });

  const readTexture = async (buffer) => {
    const texture = await new Promise((resolve, reject) => textureReader.parse(buffer, resolve, reject));
    texture.anisotropy = anisotropy;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    return texture;
  };

  const readModel = async (buffer) => {
    const { scene } = await modelReader.parseAsync(buffer, '');
    return scene.children.map(({ geometry }) => ({ geometry, triangles: geometry.index.count / 3 }));
  };

  const fetchFile = async (file, onBytes, signal) => {
    const { address, length } = versionOf(file);
    const buffer = await download(address, length, onBytes, signal);
    try {
      loaded.set(file.url, await (file.url.endsWith('.glb') ? readModel(buffer) : readTexture(buffer)));
    } catch (error) {
      throw new Error(`Could not read ${address}: ${error.message ?? error}`, { cause: error });
    }
    onBytes(length);
  };

  const openTextureReader = (threads) => {
    textureReader ??= createTextureReader(renderer);
    textureReader.setWorkerLimit(threads);
  };
  const closeTextureReader = () => {
    textureReader?.dispose();
    textureReader = null;
  };

  /** Every byte counts twice, once when it arrives and once when it has been unpacked. */
  const loadGroup = async (group, onProgress) => {
    const files = listFiles(entriesOf(group));
    const missing = files.filter(({ url }) => !loaded.has(url));
    const sizeOf = (list) => 2 * list.reduce((sum, file) => sum + versionOf(file).length, 0);
    const total = sizeOf(files);
    let done = total - sizeOf(missing);
    const watchdog = createWatchdog(PATIENCE);
    openTextureReader(onProgress ? Math.min(MOST_THREADS, Math.max(1, (navigator.hardwareConcurrency || 4) - 1)) : BACKGROUND_THREADS);
    const advance = (bytes) => {
      watchdog.renew();
      done += bytes;
      onProgress?.(done / total);
    };
    const results = await Promise.allSettled(missing.map((file) => fetchFile(file, advance, watchdog.signal)));
    watchdog.stop();
    const failure = results.find(({ status }) => status === 'rejected');
    if (failure) throw failure.reason;
  };

  /**
   * Fetches one group. Calls take turns in the order they were made; after a failure, ask again to fetch what is missing.
   * With onProgress(share from 0 to 1) somebody waits for it, without it loads in the background and leaves the processor to the game.
   */
  const load = (group, onProgress) => {
    waiting++;
    const turn = queue.then(() => loadGroup(group, onProgress));
    queue = turn.catch(closeTextureReader).then(() => {
      if (--waiting === 0) closeTextureReader();
    });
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
  const withTextures = (entry, use = (texture) => texture) =>
    Object.fromEntries(Object.entries(entry).map(([key, value]) => [key, value.url ? use(fileOf(value)) : value]));

  /** Photos to copy into a texture array: they are not on the graphics card, so drawing with one of them makes the game stall. */
  const photo = (section) => (name) => withTextures(entryOf(section, name));

  /**
   * The colour, normal and roughness maps of any mix of manifest entries as three texture arrays, one layer per entry.
   * Layers get the size of the smallest one. The same list gives the same arrays.
   */
  const mapArrays = (entries) => {
    if (!stacks.has(entries)) {
      const stack = (key) => upload(stackTextures(entries.map((entry) => fileOf(entry[key]))));
      stacks.set(entries, { map: stack('map'), normalMap: stack('normalMap'), ormMap: stack('ormMap') });
    }
    return stacks.get(entries);
  };

  const sky = (name) => {
    const { background, lighting, ...rest } = withTextures(entryOf('skies', name));
    for (const texture of [background, lighting]) {
      texture.mapping = THREE.EquirectangularReflectionMapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
      upload(texture);
    }
    return { background, lighting, ...rest };
  };

  /** The shapes of a model from fine to coarse: { geometry, triangles }. */
  const shapes = (name) => fileOf(entryOf('models', name).file);

  /** A model's shapes as `lods` and its textures, which it may share with other parts of the same kit. */
  const model = (name) => {
    const { file, ...entry } = entryOf('models', name);
    return { lods: fileOf(file), ...withTextures(entry, upload) };
  };

  return { load, surface: photo('surfaces'), facade: photo('facades'), decal: photo('decals'), mapArrays, sky, shapes, model };
}
