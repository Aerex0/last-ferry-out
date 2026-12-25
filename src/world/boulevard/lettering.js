import * as THREE from 'three';
import { paint } from '../geometry.js';

const O = [[0.16, 0], [0, 0.18], [0, 0.82], [0.16, 1], [0.46, 1], [0.62, 0.82], [0.62, 0.18], [0.46, 0], [0.16, 0]];
const BOW = [[0, 0], [0, 1], [0.42, 1], [0.58, 0.86], [0.58, 0.62], [0.42, 0.48], [0, 0.48]];
/** Lines of each letter as [across, up] points, in heights of the letter; the corners of round letters are cut off. */
const GLYPHS = {
  A: [[[0, 0], [0.34, 1], [0.68, 0]], [[0.13, 0.34], [0.55, 0.34]]],
  B: [[[0, 0.53], [0.42, 0.53], [0.55, 0.66], [0.55, 0.88], [0.42, 1], [0, 1], [0, 0], [0.45, 0], [0.6, 0.13], [0.6, 0.4], [0.45, 0.53]]],
  C: [[[0.6, 0.82], [0.46, 1], [0.16, 1], [0, 0.82], [0, 0.18], [0.16, 0], [0.46, 0], [0.6, 0.18]]],
  D: [[[0, 0], [0, 1], [0.42, 1], [0.62, 0.8], [0.62, 0.2], [0.42, 0], [0, 0]]],
  E: [[[0.52, 1], [0, 1], [0, 0], [0.52, 0]], [[0, 0.52], [0.44, 0.52]]],
  F: [[[0.52, 1], [0, 1], [0, 0]], [[0, 0.52], [0.42, 0.52]]],
  G: [[[0.6, 0.82], [0.46, 1], [0.16, 1], [0, 0.82], [0, 0.18], [0.16, 0], [0.46, 0], [0.6, 0.18], [0.6, 0.45], [0.34, 0.45]]],
  H: [[[0, 0], [0, 1]], [[0.6, 0], [0.6, 1]], [[0, 0.52], [0.6, 0.52]]],
  I: [[[0, 0], [0, 1]]],
  K: [[[0, 0], [0, 1]], [[0.58, 1], [0, 0.4]], [[0.2, 0.6], [0.6, 0]]],
  L: [[[0, 1], [0, 0], [0.48, 0]]],
  M: [[[0, 0], [0, 1], [0.38, 0.36], [0.76, 1], [0.76, 0]]],
  N: [[[0, 0], [0, 1], [0.6, 0], [0.6, 1]]],
  O: [O],
  P: [BOW],
  R: [BOW, [[0.3, 0.48], [0.6, 0]]],
  S: [[[0.58, 0.84], [0.44, 1], [0.15, 1], [0, 0.86], [0, 0.66], [0.14, 0.54], [0.44, 0.46], [0.58, 0.34], [0.58, 0.14], [0.44, 0], [0.14, 0], [0, 0.16]]],
  T: [[[0, 1], [0.62, 1]], [[0.31, 1], [0.31, 0]]],
  U: [[[0, 1], [0, 0.18], [0.16, 0], [0.46, 0], [0.62, 0.18], [0.62, 1]]],
  V: [[[0, 1], [0.32, 0], [0.64, 1]]],
  Y: [[[0, 1], [0.31, 0.46], [0.62, 1]], [[0.31, 0.46], [0.31, 0]]],
};
const SPACE = 0.42;

const widthOf = (letter) => (letter === ' ' ? SPACE : Math.max(...GLYPHS[letter].flat().map(([x]) => x)));

/** Corners on both sides of a line, mitred where it bends. */
function edges(line, half) {
  const isClosed = line.length > 2 && line[0].every((value, i) => value === line.at(-1)[i]);
  const direction = (i) => {
    const [[ax, ay], [bx, by]] = [line[i], line[i + 1]];
    const length = Math.hypot(bx - ax, by - ay);
    return [(bx - ax) / length, (by - ay) / length];
  };
  return line.map(([x, y], i) => {
    const before = i > 0 ? direction(i - 1) : isClosed ? direction(line.length - 2) : direction(0);
    const after = i < line.length - 1 ? direction(i) : isClosed ? direction(0) : before;
    const sum = [before[0] + after[0], before[1] + after[1]];
    const length = Math.hypot(...sum);
    const [dx, dy] = [sum[0] / length, sum[1] / length];
    const reach = Math.min(2, 1 / Math.max(0.4, dx * after[0] + dy * after[1])) * half;
    const end = isClosed ? 0 : i === 0 ? -half : i === line.length - 1 ? half : 0;
    return [[x - dy * reach + dx * end, y + dx * reach + dy * end], [x + dy * reach + dx * end, y - dx * reach + dy * end]];
  });
}

function strokeFaces(line, half, depth) {
  const position = [];
  const quad = (a, b, c, d) => position.push(...a, ...b, ...c, ...a, ...c, ...d);
  const at = ([x, y], z) => [x, y, z];
  const sides = edges(line, half);
  for (let i = 0; i < sides.length - 1; i++) {
    const [[left, right], [nextLeft, nextRight]] = [sides[i], sides[i + 1]];
    quad(at(left, 0), at(right, 0), at(nextRight, 0), at(nextLeft, 0));
    if (!depth) continue;
    quad(at(right, 0), at(right, -depth), at(nextRight, -depth), at(nextRight, 0));
    quad(at(left, -depth), at(left, 0), at(nextLeft, 0), at(nextLeft, -depth));
    quad(at(right, -depth), at(left, -depth), at(nextLeft, -depth), at(nextRight, -depth));
  }
  if (depth) {
    const [[firstLeft, firstRight], [lastLeft, lastRight]] = [sides[0], sides.at(-1)];
    quad(at(firstLeft, 0), at(firstLeft, -depth), at(firstRight, -depth), at(firstRight, 0));
    quad(at(lastRight, 0), at(lastRight, -depth), at(lastLeft, -depth), at(lastLeft, 0));
  }
  return position;
}

/** Every letter of a text on its own, as { x, points }: the triangles of a letter that begins at x 0, and where it belongs in a centred line. */
function setLetters(text, { weight = 0.17, gap = 0.3, depth = 0 }) {
  const letters = [...text];
  let x = -letters.reduce((sum, letter) => sum + widthOf(letter) + gap, -gap) / 2;
  return letters.map((letter) => {
    const from = x;
    x += widthOf(letter) + gap;
    return { x: from, points: letter === ' ' ? [] : GLYPHS[letter].flatMap((line) => strokeFaces(line, weight / 2, depth)) };
  });
}

const toLetter = (points, look) => {
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return paint(geometry, look);
};

/**
 * Capital letters that face +z, one geometry each, standing on y 0 around x 0. `style`: weight of the lines, gap
 * between letters and depth, all in heights of a letter; without depth they are only painted on.
 */
export const lettering = (text, height, look, style = {}) =>
  setLetters(text, style).filter(({ points }) => points.length).map(({ x, points }) => toLetter(points, look).scale(height, height, height).translate(x * height, 0, 0));
