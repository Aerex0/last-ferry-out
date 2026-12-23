import { bounds, place, simplify } from './geometry.mjs';
import { writeGlb } from './glb.mjs';
import { grade } from './image.mjs';
import { openModel } from './modelSources.mjs';
import { writeAsset } from './output.mjs';
import { saveMaps } from './surfaces.mjs';

const round = (value) => Number(value.toFixed(3));
const saved = new Map();

/** Parts of one kit share their textures under the name of the kit. */
function saveTextures(name, images, recipe) {
  if (!saved.has(name)) {
    if (recipe.saturation || recipe.mean) grade(images.colour, recipe);
    saved.set(name, saveMaps(`models/${name}`, images));
  }
  return saved.get(name);
}

/** painted: the alpha of the packed map tells where paint takes the colour of the material. */
export async function saveModel(name, lods, textures, { cutout, doubleSided, painted, pivot }) {
  return {
    file: await writeAsset(`models/${name}.glb`, await writeGlb(lods)),
    ...textures,
    size: bounds(lods[0]).size.map(round),
    triangles: lods.map(({ indices }) => indices.length / 3),
    ...(cutout && { cutout }),
    ...(doubleSided && { doubleSided }),
    ...(painted && { painted }),
    ...(pivot && { pivot }),
  };
}

export async function buildModel(name, recipe) {
  const { geometry, ...images } = await openModel(recipe);
  const textures = await saveTextures(recipe.kit ?? name, images, recipe);
  place(geometry, recipe);
  return saveModel(name, recipe.triangles.map((triangles) => simplify(geometry, triangles)), textures, recipe);
}
