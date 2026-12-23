import { createImage, toLinear, toSrgb } from './image.mjs';

const SAMPLES = 3;
const HIDDEN = -1;
const FLAT = { tangent: [1, 0, 0], bitangent: [0, 1, 0] };

/** Rectangle [x0, y0, x1, y1] facing the viewer at depth z, with its edges broken by a bevel. */
export function panel([x0, y0, x1, y1], z, bevel = 0) {
  const ring = (inset) => [[x0 + inset, y0 + inset], [x1 - inset, y0 + inset], [x1 - inset, y1 - inset], [x0 + inset, y1 - inset]];
  const [outer, inner] = [ring(0), ring(bevel)];
  const slopes = [[0, -0.8, 0.6], [0.8, 0, 0.6], [0, 0.8, 0.6], [-0.8, 0, 0.6]];
  const quads = [{ corners: inner, normal: [0, 0, 1] }];
  if (bevel > 0) slopes.forEach((normal, i) => quads.push({ corners: [outer[i], outer[(i + 1) % 4], inner[(i + 1) % 4], inner[i]], normal }));
  const position = quads.flatMap(({ corners }) => corners.flatMap(([x, y]) => [x, y, z]));
  const normal = quads.flatMap(({ normal }) => [0, 1, 2, 3].flatMap(() => normal));
  const uv = quads.flatMap(({ corners }) => corners.flatMap(([x, y]) => [x, y]));
  return { position, normal, uv, indices: quads.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((corner) => i * 4 + corner)) };
}

/** Moves the part of a geometry inside the rectangle `from` onto the rectangle `to`, scaling whatever sticks out with it. */
export function fit({ position, ...rest }, from, to, depth = 0) {
  const scale = [(to[2] - to[0]) / (from[2] - from[0]), (to[3] - to[1]) / (from[3] - from[1])];
  const moved = Float32Array.from(position, (value, i) => (i % 3 === 2 ? value + depth : to[i % 3] + (value - from[i % 3]) * scale[i % 3]));
  return { ...rest, position: moved };
}

/** Bilinear, repeating; writes three values from 0 to 1 into `out`. */
export function sampleImage({ data, width, height }, u, v, out) {
  const x = (u - Math.floor(u)) * width - 0.5;
  const y = (v - Math.floor(v)) * height - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = (y - y0) / 255;
  const left = ((x0 + width) % width) * 4;
  const right = ((x0 + 1) % width) * 4;
  const top = ((y0 + height) % height) * width * 4;
  const bottom = ((y0 + 1) % height) * width * 4;
  for (let c = 0; c < 3; c++) {
    const upper = data[top + left + c] * (1 - fx) + data[top + right + c] * fx;
    const lower = data[bottom + left + c] * (1 - fx) + data[bottom + right + c] * fx;
    out[c] = upper * (1 / 255 - fy) + lower * fy;
  }
  return out;
}

/**
 * Looks at a piece of wall straight from the front: x to the right, y up, z towards the viewer, in metres.
 * A material is { shade(u, v, out) } that fills colour (linear), normal, rough, metal, glass and wall of `out`.
 */
export function createWallView([width, height], [metresWide, metresHigh]) {
  const [columns, rows] = [width * SAMPLES, height * SAMPLES];
  const depth = new Float32Array(columns * rows);
  const seen = new Int32Array(columns * rows);
  const across = new Float32Array(columns * rows * 2);
  let triangles = [];

  const clear = () => {
    depth.fill(-Infinity);
    seen.fill(HIDDEN);
    triangles = [];
  };

  const drawTriangle = (triangle, id) => {
    const [a, b, c] = triangle.points.map(([x, y, z]) => [(x / metresWide) * columns, (1 - y / metresHigh) * rows, z]);
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-9) return;
    const from = (axis, limit) => Math.max(0, Math.min(limit, Math.floor(Math.min(a[axis], b[axis], c[axis]))));
    const to = (axis, limit) => Math.max(0, Math.min(limit, Math.ceil(Math.max(a[axis], b[axis], c[axis]))));
    for (let row = from(1, rows); row < to(1, rows); row++) {
      for (let column = from(0, columns); column < to(0, columns); column++) {
        const [x, y] = [column + 0.5, row + 0.5];
        const wb = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / area;
        const wc = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area;
        if (wb < 0 || wc < 0 || wb + wc > 1) continue;
        const z = a[2] + (b[2] - a[2]) * wb + (c[2] - a[2]) * wc;
        const at = row * columns + column;
        if (z <= depth[at]) continue;
        depth[at] = z;
        seen[at] = id;
        across[at * 2] = wb;
        across[at * 2 + 1] = wc;
      }
    }
  };

  const add = ({ position, normal, uv, indices }, material) => {
    const pick = (values, size, i) => Array.from({ length: size }, (_, k) => values[i * size + k]);
    for (let i = 0; i < indices.length; i += 3) {
      const corners = [indices[i], indices[i + 1], indices[i + 2]];
      const triangle = {
        material,
        points: corners.map((corner) => pick(position, 3, corner)),
        normals: corners.map((corner) => pick(normal, 3, corner)),
        uvs: corners.map((corner) => pick(uv, 2, corner)),
      };
      triangle.basis = material.isPlanar ? FLAT : tangents(triangle);
      triangles.push(triangle);
      drawTriangle(triangle, triangles.length - 1);
    }
  };

  /** Averages the samples of every pixel: linear colour, glass, normal, roughness, metalness, wall, depth and coverage. */
  const develop = () => {
    const size = width * height;
    const result = {
      width, height, colour: new Float32Array(size * 3), normal: new Float32Array(size * 3), glass: new Float32Array(size),
      rough: new Float32Array(size), metal: new Float32Array(size), wall: new Float32Array(size), depth: new Float32Array(size),
      coverage: new Float32Array(size),
    };
    const out = { colour: [0, 0, 0], normal: [0, 0, 1], rough: 1, metal: 0, glass: 0, wall: 0 };
    const share = 1 / SAMPLES ** 2;
    for (let at = 0; at < seen.length; at++) {
      if (seen[at] === HIDDEN) continue;
      const pixel = Math.floor(Math.floor(at / columns) / SAMPLES) * width + Math.floor((at % columns) / SAMPLES);
      shadeSample(triangles[seen[at]], across[at * 2], across[at * 2 + 1], out);
      for (let c = 0; c < 3; c++) {
        result.colour[pixel * 3 + c] += out.colour[c] * share;
        result.normal[pixel * 3 + c] += out.normal[c] * share;
      }
      for (const key of ['rough', 'metal', 'glass', 'wall']) result[key][pixel] += out[key] * share;
      result.depth[pixel] += depth[at] * share;
      result.coverage[pixel] += share;
    }
    return result;
  };

  return { clear, add, develop };
}

export const createMaps = (width, height) => ({ colour: createImage(width, height), normal: createImage(width, height), orm: createImage(width, height) });

/**
 * Writes a developed view into the maps of a texture set with its top left corner at the given pixel.
 * alpha and mask: one value per pixel for the spare channels of the colour and of the packed map.
 */
export function storeView({ colour, normal, orm }, view, shadow, [left, top], { alpha, mask } = {}) {
  for (let i = 0; i < view.width * view.height; i++) {
    const to = ((top + Math.floor(i / view.width)) * colour.width + left + (i % view.width)) * 4;
    const covered = view.coverage[i] || 1;
    const length = Math.hypot(...view.normal.subarray(i * 3, i * 3 + 3));
    for (let c = 0; c < 3; c++) {
      colour.data[to + c] = 255 * toSrgb(Math.min(1, view.colour[i * 3 + c] / covered));
      normal.data[to + c] = length > 0 ? 127.5 + (127.5 * view.normal[i * 3 + c]) / length : [128, 128, 255][c];
    }
    colour.data[to + 3] = 255 * (alpha ? alpha[i] : 1);
    normal.data[to + 3] = 255;
    [shadow[i], view.rough[i] / covered, view.metal[i] / covered, mask ? mask[i] : 1].forEach((value, c) => { orm.data[to + c] = 255 * value; });
  }
}

/** Directions in which u and v grow, for normal maps whose green points up while v points down. */
function tangents({ points: [a, b, c], uvs: [ta, tb, tc] }) {
  const edge = (p, q) => q.map((value, i) => value - p[i]);
  const [e1, e2, d1, d2] = [edge(a, b), edge(a, c), edge(ta, tb), edge(ta, tc)];
  const determinant = d1[0] * d2[1] - d2[0] * d1[1];
  if (Math.abs(determinant) < 1e-12) return FLAT;
  const unit = (v) => v.map((value) => value / (Math.hypot(...v) || 1));
  return {
    tangent: unit(e1.map((value, i) => (value * d2[1] - e2[i] * d1[1]) / determinant)),
    bitangent: unit(e1.map((value, i) => (value * d2[0] - e2[i] * d1[0]) / determinant)),
  };
}

function shadeSample({ material, uvs: [ta, tb, tc], normals: [na, nb, nc], basis: { tangent, bitangent } }, wb, wc, out) {
  const wa = 1 - wb - wc;
  material.shade(ta[0] * wa + tb[0] * wb + tc[0] * wc, ta[1] * wa + tb[1] * wb + tc[1] * wc, out);
  const [x, y, z] = out.normal;
  let length = 0;
  for (let i = 0; i < 3; i++) {
    out.normal[i] = (na[i] * wa + nb[i] * wb + nc[i] * wc) * z + tangent[i] * x + bitangent[i] * y;
    length += out.normal[i] ** 2;
  }
  length = Math.sqrt(length) || 1;
  for (let i = 0; i < 3; i++) out.normal[i] /= length;
}

/** Darkens creases: how much deeper a pixel lies than its surroundings, at three distances. */
export function occlusion({ depth, width, height }, metresPerPixel) {
  const result = new Float32Array(depth.length).fill(1);
  for (const reach of [0.03, 0.09, 0.27]) {
    const around = blur(depth, width, height, Math.max(1, Math.round(reach / metresPerPixel)));
    for (let i = 0; i < depth.length; i++) result[i] *= 1 - 0.55 * Math.min(1, Math.max(0, around[i] - depth[i]) / reach);
  }
  return result;
}

function blur(values, width, height, radius) {
  let current = values;
  for (const [step, lines, length, stride] of [[1, height, width, width], [width, width, height, 1]]) {
    const next = new Float32Array(values.length);
    for (let line = 0; line < lines; line++) {
      const at = (i) => current[line * stride + Math.min(length - 1, Math.max(0, i)) * step];
      let sum = 0;
      for (let i = -radius; i <= radius; i++) sum += at(i);
      for (let i = 0; i < length; i++) {
        next[line * stride + i * step] = sum / (radius * 2 + 1);
        sum += at(i + radius + 1) - at(i - radius);
      }
    }
    current = next;
  }
  return current;
}

const scratch = new Float32Array(3);
const LINEAR = Float32Array.from({ length: 1024 }, (_, i) => toLinear(i / 1023));

/** Material from a set of images. `tile` maps metres to the image; without it the model's own uv is used. */
export function createImageMaterial({ colour, normal, orm }, { tile, tint = [1, 1, 1], wall = 0, glass = 0, rough = 1 } = {}) {
  const shade = (u, v, out) => {
    const s = tile ? u / tile[0] : u;
    const t = tile ? 1 - v / tile[1] : v;
    sampleImage(colour, s, t, scratch);
    for (let c = 0; c < 3; c++) out.colour[c] = LINEAR[Math.round(scratch[c] * 1023)] * tint[c];
    sampleImage(normal, s, t, scratch);
    for (let c = 0; c < 3; c++) out.normal[c] = scratch[c] * 2 - 1;
    sampleImage(orm, s, t, scratch);
    out.rough = scratch[1] * rough;
    out.metal = scratch[2];
    out.glass = glass;
    out.wall = wall;
  };
  return { shade, isPlanar: Boolean(tile) };
}

export function createPlainMaterial({ colour, rough = 0.5, metal = 0, glass = 0 }) {
  const shade = (u, v, out) => {
    for (let c = 0; c < 3; c++) out.colour[c] = colour[c];
    out.normal[0] = out.normal[1] = 0;
    out.normal[2] = 1;
    Object.assign(out, { rough, metal, glass, wall: 0 });
  };
  return { shade, isPlanar: true };
}
