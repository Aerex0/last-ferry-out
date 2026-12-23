import { SURFACES } from './catalogue.mjs';
import { grade, paste } from './image.mjs';
import { loadOrm, openTextureSet } from './textureSets.mjs';

const mirrored = (value) => Math.abs((((value + 1) % 2) + 2) % 2 - 1);

/**
 * Several of the game's surfaces as cells of one texture of `grid` x `grid` cells, for models with a single material.
 * flats: { name: { surface, cell: [column, row], cells: [wide, high], metres: [wide, high], ...changes to its colouring } }.
 */
export function createFlatAtlas(flats, grid) {
  /** Texture coordinates of a point inside a block of cells, itself given from 0 to 1. */
  const inCell = ([column, row], [width, height], u, v) => [(column + u * width) / grid, 1 - (row + (1 - v) * height) / grid];

  /** Texture coordinates of a point given in metres on a surface, which repeats mirrored so that it never leaves its cells. */
  const onFlat = (name, x, y) => {
    const { cell, cells, metres } = flats[name];
    return inCell(cell, cells, 0.01 + 0.98 * mirrored(x / metres[0]), 0.01 + 0.98 * mirrored(y / metres[1]));
  };

  const loadFlat = async ({ surface, cell, cells, metres, ...changes }, atlas) => {
    const { from, ...colouring } = SURFACES[surface];
    const pixels = atlas.colour.width / grid;
    const size = [cells[0] * pixels, cells[0] * pixels];
    const set = openTextureSet(from, '1K');
    const [colour, normal, orm] = await Promise.all([set.load('colour', size), set.load('normal', size), loadOrm(set, size, { height: false })]);
    grade(colour, { ...colouring, ...changes });
    for (const [name, image] of Object.entries({ colour, normal, orm })) paste(atlas[name], image, cell.map((index) => index * pixels), cells[1] * pixels);
  };

  return { inCell, onFlat, loadFlats: (atlas) => Promise.all(Object.values(flats).map((flat) => loadFlat(flat, atlas))) };
}
