import { decode, pack, stretch } from './image.mjs';
import { readOriginal } from './originals.mjs';

/**
 * Where each library keeps the maps of one asset: [original, zip entry or undefined, channel].
 * `packed` is an image that already holds occlusion, roughness and metalness in red, green and blue.
 */
const LAYOUTS = {
  polyhaven: (id, resolution) => {
    const file = (name) => [`polyhaven/${id}/${resolution.toLowerCase()}/${name}`];
    return { colour: file('Diffuse'), normal: file('nor_gl'), packed: file('arm'), height: file('Displacement') };
  },
  ambientcg: (id, resolution) => {
    const file = (name) => [`ambientcg/${id}/${resolution}`, `_${name}.jpg`];
    return {
      colour: file('Color'), normal: file('NormalGL'), occlusion: file('AmbientOcclusion'), roughness: file('Roughness'),
      metalness: file('Metalness'), height: file('Displacement'), opacity: file('Opacity'),
    };
  },
  pbrpx: (id, resolution, lod) => {
    const name = id.split('/').pop();
    const file = (map) => [`pbrpx/${id}/${resolution}/${name}_${map}.jpg`];
    if (lod >= 4) return { colour: file(`albedo_LOD${lod}`), normal: file(`normal_LOD${lod}`) };
    return {
      colour: file('albedo'), normal: file(lod === undefined ? 'normal' : `normal_LOD${lod}`), occlusion: file('ao'), roughness: file('roughness'),
      height: file('displacement'), opacity: file('opacity'),
    };
  },
};

/**
 * Loads the maps of `from`, for example 'polyhaven/asphalt_02', by role and at the wanted pixel size.
 * lod: which of its own levels of detail a scanned model is taken from; the coarse ones have a layout and textures of their own.
 */
export function openTextureSet(from, resolution, lod) {
  const [library, ...id] = from.split('/');
  const layout = LAYOUTS[library](id.join('/'), resolution, lod);
  const load = async (role, size) => {
    if (!layout[role]) return null;
    const [key, entry] = layout[role];
    const bytes = await readOriginal(key, entry);
    return bytes && decode(bytes, size);
  };
  return { load };
}

const channel = (image, index, fallback) => (image ? { image, channel: index } : fallback);

/** Occlusion from the red channel of an image. Some libraries leave it black when they have none. */
export function occlusionOf(image) {
  if (!image) return 255;
  let sum = 0;
  for (let i = 0; i < image.data.length; i += 4) sum += image.data[i];
  return sum / (image.data.length / 4) < 10 ? 255 : { image, channel: 0 };
}

/** Occlusion, roughness and metalness, with height in alpha. */
export async function loadOrm(set, size, { metalness = 0, height = true } = {}) {
  const [packed, occlusion, roughness, metal, relief] = await Promise.all([
    set.load('packed', size), set.load('occlusion', size), set.load('roughness', size), set.load('metalness', size),
    height ? set.load('height', size) : null,
  ]);
  const image = pack([
    occlusionOf(packed ?? occlusion),
    channel(packed, 1, channel(roughness, 0, 230)),
    channel(packed, 2, channel(metal, 0, metalness * 255)),
    channel(relief, 0, 255),
  ], size);
  if (relief) stretch(image, 3);
  return image;
}
