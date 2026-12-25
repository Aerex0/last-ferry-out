import { HALVED } from './catalogue.mjs';
import { halve } from './halve.mjs';
import { bleed, cutOut, grade, meanColour } from './image.mjs';
import { encode } from './ktx2.mjs';
import { writeTexture } from './output.mjs';
import { loadOrm, openTextureSet } from './textureSets.mjs';

const pair = (value) => (Array.isArray(value) ? value : [value, value]);
const round = (value) => Number(value.toFixed(4));
const resolutionFor = (size) => `${Math.max(1024, ...size) / 1024}K`;

export async function saveMaps(path, { colour, normal, orm }, precise = []) {
  const save = async (suffix, image, kind) => {
    const file = await encode(image, { kind, precise: precise.includes(suffix) });
    return writeTexture(`${path}-${suffix}.ktx2`, HALVED.includes(path) ? halve(file) : file);
  };
  const [map, normalMap, ormMap] = await Promise.all([
    save('colour', colour, 'colour'), save('normal', normal, 'normal'), save('orm', orm, 'data'),
  ]);
  return { map, normalMap, ormMap };
}

export async function buildSurface(name, recipe) {
  const { from, pixels = 1024, metres, precise, metalness } = recipe;
  const size = pair(pixels);
  const set = openTextureSet(from, resolutionFor(size));
  const [colour, normal, orm] = await Promise.all([
    set.load('colour', size), set.load('normal', size), loadOrm(set, [1024, 1024], { metalness }),
  ]);
  grade(colour, recipe);
  const maps = await saveMaps(`surfaces/${name}`, { colour, normal, orm }, precise);
  return { ...maps, metres: pair(metres), mean: meanColour(colour).map(round) };
}

/** Like a surface, with the outline in the alpha of the colour map. */
export async function buildDecal(name, recipe) {
  const { from, pixels = 1024, metres, below } = recipe;
  const size = pair(pixels);
  const set = openTextureSet(from, resolutionFor(size));
  const [colour, normal, orm, outline] = await Promise.all([
    set.load('colour', size), set.load('normal', size), loadOrm(set, size.map((side) => Math.max(256, side / 2)), { height: false }),
    set.load(below ? 'height' : 'opacity', size),
  ]);
  cutOut(colour, outline, below);
  grade(colour, recipe);
  bleed(colour);
  return { ...(await saveMaps(`decals/${name}`, { colour, normal, orm })), metres: pair(metres) };
}
