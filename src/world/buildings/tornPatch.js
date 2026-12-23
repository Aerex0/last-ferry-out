const mix = (a, b, t) => a + (b - a) * t;
const mixPoint = (a, b, t) => a.map((value, i) => mix(value, b[i], t));

/**
 * Emits the part of a curved patch where `field` is positive, cut along the zero line, and
 * thickens the cut. A null `part` skips the front face. `at(s, t)` returns { point, normal, uv }; `onCut(from, to, outward)` sees every broken edge.
 */
export function emitTornPatch(surface, { columns, rows, at, field, thickness, part, cutPart, shade, doubleSided, onCut }) {
  const stride = columns + 1;
  const nodes = [];
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const node = at(column / columns, row / rows);
      node.value = field(node.point);
      nodes.push(node);
    }
  }

  const crossing = (a, b) => {
    const t = a.value / (a.value - b.value);
    return { point: mixPoint(a.point, b.point, t), normal: mixPoint(a.normal, b.normal, t), uv: mixPoint(a.uv, b.uv, t), cut: true };
  };

  const behind = ({ point, normal }) => point.map((value, i) => value - normal[i] * thickness);

  const emitCell = (corners) => {
    const kept = [];
    corners.forEach((corner, i) => {
      const next = corners[(i + 1) % 4];
      if (corner.value > 0) kept.push(corner);
      if (corner.value > 0 !== next.value > 0) kept.push(crossing(corner, next));
    });
    if (kept.length < 3) return;
    const uvs = kept.map(({ uv }) => uv);
    if (part !== null) surface.polygon(kept.map(({ point }) => point), uvs, part, shade, kept.map(({ normal }) => normal));
    if (doubleSided) {
      const back = [...kept].reverse();
      surface.polygon(back.map(behind), back.map(({ uv }) => uv), doubleSided, shade * 0.6, back.map(({ normal }) => normal.map((value) => -value)));
    }
    kept.forEach((from, i) => {
      const to = kept[(i + 1) % kept.length];
      if (!from.cut || !to.cut) return;
      const [near, far] = [behind(from), behind(to)];
      surface.polygon([to.point, from.point, near, far], [to.uv, from.uv, from.uv, to.uv], cutPart, 1);
      onCut?.(from.point, to.point, from.normal);
    });
  };

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const i = row * stride + column;
      emitCell([nodes[i], nodes[i + 1], nodes[i + 1 + stride], nodes[i + stride]]);
    }
  }
}
