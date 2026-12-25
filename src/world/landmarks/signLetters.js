import * as THREE from 'three';
import { merge, paint } from '../geometry.js';

/** Strokes of each letter from [x, y] to [x, y], in heights of the letter. */
const GLYPHS = {
  A: [[0, 0, 0.32, 1], [0.32, 1, 0.64, 0], [0.12, 0.34, 0.52, 0.34]],
  E: [[0, 0, 0, 1], [0, 1, 0.5, 1], [0, 0.52, 0.42, 0.52], [0, 0, 0.5, 0]],
  F: [[0, 0, 0, 1], [0, 1, 0.5, 1], [0, 0.5, 0.42, 0.5]],
  I: [[0, 0, 0, 1]],
  L: [[0, 0, 0, 1], [0, 0, 0.48, 0]],
  M: [[0, 0, 0, 1], [0, 1, 0.36, 0.4], [0.36, 0.4, 0.72, 1], [0.72, 1, 0.72, 0]],
  N: [[0, 0, 0, 1], [0, 1, 0.58, 0], [0.58, 0, 0.58, 1]],
  R: [[0, 0, 0, 1], [0, 1, 0.42, 1], [0.42, 1, 0.54, 0.88], [0.54, 0.88, 0.54, 0.62], [0.54, 0.62, 0.42, 0.5], [0.42, 0.5, 0, 0.5], [0.26, 0.5, 0.56, 0]],
  T: [[0, 1, 0.62, 1], [0.31, 0, 0.31, 1]],
  Y: [[0, 1, 0.3, 0.48], [0.6, 1, 0.3, 0.48], [0.3, 0, 0.3, 0.48]],
};
const STROKE = 0.15;
const GAP = 0.3;
const SPACE = 0.5;

const widthOf = (letter) => (letter === ' ' ? SPACE - GAP : Math.max(...GLYPHS[letter].map(([x0, , x1]) => Math.max(x0, x1))));

function stroke([x0, y0, x1, y1], height, depth, look) {
  const length = (Math.hypot(x1 - x0, y1 - y0) + STROKE) * height;
  const bar = new THREE.BoxGeometry(length, STROKE * height, depth).rotateZ(Math.atan2(y1 - y0, x1 - x0));
  return paint(bar.translate(((x0 + x1) / 2) * height, ((y0 + y1) / 2 - 0.5) * height, 0), look);
}

/** Raised capital letters that face +z, centred on the origin. */
export function signLetters(text, height, look, depth = 0.08) {
  const letters = [...text];
  const total = letters.reduce((sum, letter) => sum + widthOf(letter) + GAP, -GAP);
  let x = (-total / 2) * height;
  return merge(letters.flatMap((letter) => {
    const from = x;
    x += (widthOf(letter) + GAP) * height;
    return (GLYPHS[letter] ?? []).map((line) => stroke(line, height, depth, look).translate(from, 0, 0));
  }));
}
