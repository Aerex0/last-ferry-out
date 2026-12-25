import { clamp } from '../../core/math.js';
import { chance } from './sections.js';
import { BREAK } from './surface.js';

const LOOSENESS = 0.5;
const NEIGHBOURS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** Cells that the break runs through are cut again in so many steps each way. */
const STEPS = 3;

const mix = (a, b, t) => a + (b - a) * t;
const mixPoint = (a, b, t) => a.map((value, i) => mix(value, b[i], t));
const between = (a, b, t) => ({
  point: mixPoint(a.point, b.point, t), normal: mixPoint(a.normal, b.normal, t), uv: mixPoint(a.uv, b.uv, t), shade: mix(a.shade, b.shade, t), value: mix(a.value, b.value, t),
});

/** Inner nodes of a cell that nothing on their side of the break connects to its borders change sides, so that no chip floats in the air. */
function settle(nodes) {
  const width = STEPS + 1;
  const held = nodes.map((_, i) => i < width || i >= width * STEPS || i % width === 0 || i % width === STEPS);
  const isHeldBy = (i) => (other) => held[other] && nodes[other].value > 0 === nodes[i].value > 0;
  for (let pass = 0; pass < STEPS; pass++) {
    nodes.forEach((_, i) => {
      held[i] ||= [i - 1, i + 1, i - width, i + width].some(isHeldBy(i));
    });
  }
  nodes.forEach((node, i) => {
    if (!held[i]) node.value *= -1;
  });
}

/**
 * Emits the part of a curved patch where `field` is positive, cut along the zero line, and
 * thickens the cut. A null `part` skips the front face. `at(s, t)` returns { point, normal, uv, shade }, with `shade` from 0 for dark to 1;
 * `onCut(from, to, outward)` sees every broken edge. `groupAt(column, row)` also cuts the patch into pieces, by the name of the
 * piece that a cell belongs to; `onCell(column, row)` is called before the faces of a cell. Where `isRagged(point)`, cuts run in smaller steps.
 */
export function emitTornPatch(surface, { columns, rows, at, field, thickness, part, cutPart, doubleSided, onCut, groupAt, onCell, isRagged = () => false }) {
  const stride = columns + 1;
  const nodes = [];
  const shifted = (i, count, draw) => (i === 0 || i === count ? i : i + (draw - 0.5) * LOOSENESS) / count;

  /** Inner nodes leave their straight lines, always the same way in the same place: whatever is cut from both sides still fits. */
  const nodeAt = (column, row) => {
    const [u, v] = at(column / columns, row / rows).uv;
    return at(shifted(column, columns, chance(u, v)), shifted(row, rows, chance(v, u)));
  };

  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const node = nodeAt(column, row);
      node.value = field(...node.point);
      nodes.push(node);
    }
  }

  const crossing = (a, b) => between(a, b, a.value / (a.value - b.value));

  /** The part with how close each corner is to the break. */
  const worn = (ofPart, corners) => corners.map(({ value }) => ofPart + BREAK.most * clamp(1 - value / BREAK.reach, 0, 1));
  const behind = ({ point, normal }) => point.map((value, i) => value - normal[i] * thickness);

  /** `borders` tells for each side of the cell, starting at the lower one, whether a piece ends there. */
  const emitCell = (corners, borders) => {
    const kept = [];
    const sides = [];
    corners.forEach((corner, i) => {
      const next = corners[(i + 1) % 4];
      if (corner.value > 0) {
        kept.push(corner);
        sides.push([(i + 3) % 4, i]);
      }
      if (corner.value > 0 !== next.value > 0) {
        kept.push(crossing(corner, next));
        sides.push([i]);
      }
    });
    if (kept.length < 3) return;
    const uvs = kept.map(({ uv }) => uv);
    if (part !== null) surface.polygon(kept.map(({ point }) => point), uvs, worn(part, kept), kept.map(({ shade }) => shade), kept.map(({ normal }) => normal));
    if (doubleSided) {
      const back = [...kept].reverse();
      surface.polygon(back.map(behind), back.map(({ uv }) => uv), worn(doubleSided, back), back.map(({ shade }) => shade * 0.6), back.map(({ normal }) => normal.map((value) => -value)));
    }
    kept.forEach((from, i) => {
      const next = (i + 1) % kept.length;
      const to = kept[next];
      const side = sides[i].find((own) => sides[next].includes(own));
      const isTorn = side === undefined;
      if (!isTorn && !borders?.[side]) return;
      const [near, far] = [behind(from), behind(to)];
      surface.polygon([to.point, from.point, near, far], [to.uv, from.uv, from.uv, to.uv], cutPart, [to.shade, from.shade, from.shade, to.shade]);
      if (isTorn) onCut?.(from.point, to.point, from.normal);
    });
  };

  /** On its sides the finer grid keeps to the straight lines between the corners, so that neighbours fit. */
  const emitRagged = ([a, b, c, d], borders) => {
    const width = STEPS + 1;
    const nodes = Array.from({ length: width * width }, (_, i) => {
      const [column, row] = [i % width, Math.floor(i / width)];
      const node = between(between(a, b, column / STEPS), between(d, c, column / STEPS), row / STEPS);
      if (column % STEPS && row % STEPS) node.value = field(...node.point);
      return node;
    });
    settle(nodes);
    for (let row = 0; row < STEPS; row++) {
      for (let column = 0; column < STEPS; column++) {
        const i = row * width + column;
        const isAtSide = [row === 0, column === STEPS - 1, row === STEPS - 1, column === 0];
        emitCell([nodes[i], nodes[i + 1], nodes[i + 1 + width], nodes[i + width]], isAtSide.map((isAt, side) => isAt && borders?.[side]));
      }
    }
  };

  const isOutside = (column, row) => column < 0 || row < 0 || column === columns || row === rows;
  const bordersOf = (column, row) => NEIGHBOURS.map(([right, up]) => isOutside(column + right, row + up) || groupAt(column + right, row + up) !== groupAt(column, row));

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const i = row * stride + column;
      onCell?.(column, row);
      const corners = [nodes[i], nodes[i + 1], nodes[i + 1 + stride], nodes[i + stride]];
      const isCut = corners.some(({ value }) => value > 0 !== corners[0].value > 0) && corners.some(({ point }) => isRagged(point));
      (isCut ? emitRagged : emitCell)(corners, groupAt && bordersOf(column, row));
    }
  }
}
