import { PART, SLAB } from './surface.js';

const CUTS = 4;

/**
 * Writes a part of a floor that ends in a broken edge with bare steel. `place(along, depth, drop)` gives its points: `along` from 0 to 1,
 * `depth` in metres, starting at `root` and ending between `reach[0]` and `reach[1]`, `drop` in metres below the top.
 */
export function writeBrokenSlab(surface, place, { root, reach }, random, rebar) {
  const ends = Array.from({ length: CUTS + 1 }, () => reach[0] + (reach[1] - reach[0]) * random());
  const face = (points, part) => surface.polygon(points, points.map(([x, y, z]) => [x + z, y + z]), part, 0.8);
  const [from, to] = [place(0, 0, 0), place(0, 1, 0)];
  const outward = to.map((value, i) => value - from[i]);

  for (let i = 0; i < CUTS; i++) {
    const [s0, s1, d0, d1] = [i / CUTS, (i + 1) / CUTS, ends[i], ends[i + 1]];
    face([place(s1, root, 0), place(s0, root, 0), place(s0, d0, 0), place(s1, d1, 0)], PART.concrete);
    face([place(s0, root, SLAB), place(s1, root, SLAB), place(s1, d1, SLAB), place(s0, d0, SLAB)], PART.concrete);
    face([place(s0, d0, 0), place(s0, d0, SLAB), place(s1, d1, SLAB), place(s1, d1, 0)], PART.broken);
    if (random() < 0.8) rebar(place((s0 + s1) / 2, (d0 + d1) / 2, SLAB / 2), outward);
  }
  face([place(0, root, 0), place(0, root, SLAB), place(0, ends[0], SLAB), place(0, ends[0], 0)], PART.broken);
  face([place(1, ends[CUTS], 0), place(1, ends[CUTS], SLAB), place(1, root, SLAB), place(1, root, 0)], PART.broken);
}
