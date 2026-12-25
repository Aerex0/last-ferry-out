import * as THREE from 'three';
import { cover, paint } from '../geometry.js';

/**
 * Steelwork made of sheets. An outline is a closed line of [x, z] points that runs forward (-z) on the right side,
 * which makes walls face outward and floors face up. Reversed, a wall faces inward.
 */
export const mirrored = (half) => [...half, ...half.map(([x, z]) => [-x, -z]), half[0]];

export const raise = (outline, y) => outline.map(([x, z]) => [x, typeof y === 'function' ? y(z) : y, z]);

/** Sheet between two lines of [x, y, z] points; `lookAt(centre)` gives the look of each stretch, or null for an opening. */
export function sheet(lower, upper, lookAt) {
  const middle = (i) => [0, 1, 2].map((axis) => (lower[i][axis] + lower[i + 1][axis] + upper[i][axis] + upper[i + 1][axis]) / 4);
  const stretches = lower.slice(1).map((_, i) => ({ i, look: lookAt(middle(i)) })).filter(({ look }) => look);
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.Float32BufferAttribute([...lower, ...upper].flat(), 3));
  skin.setIndex(stretches.flatMap(({ i }) => [i, i + 1, i + 1 + lower.length, i, i + 1 + lower.length, i + lower.length]));
  skin.computeVertexNormals();
  const painted = paint(skin, '#ffffff');
  stretches.forEach(({ look }, nth) => cover(painted.attributes, nth * 6, nth * 6 + 6, look));
  return painted;
}

export const wall = (outline, from, to, look) => sheet(raise(outline, from), raise(outline, to), () => look);

/** Flat ledge between two outlines at one height. */
export const ledge = (outer, inner, y, look) => sheet(raise(outer, y), raise(inner, y), () => look);

/** Level sheet inside a convex outline, seen from above or, with `isCeiling`, from below. */
export function floor(outline, y, look, isCeiling = false) {
  const line = raise(isCeiling ? [...outline].reverse() : outline, y);
  return sheet(line, line.map(() => [0, y, 0]), () => look);
}

/** Positions on both sides of every window along a wall that reaches `half` metres either way from its middle. */
export function windowEdges(half, pitch, width) {
  const count = Math.floor((half - width / 2) / pitch);
  return Array.from({ length: 2 * count + 1 }, (_, i) => (count - i) * pitch).flatMap((at) => [at + width / 2, at - width / 2]);
}

export const inWindow = (along, pitch, width) => Math.abs(along - Math.round(along / pitch) * pitch) < width / 2;

/** Outline of a deck house with rounded corners and a point at the edge of every window. */
export function houseOutline({ width, length, corner, pitch = 2.4, pane = 1.6 }) {
  const edges = (half) => [half, ...windowEdges(half, pitch, pane), -half];
  const bend = [0.25, 0.5, 0.75].map((share) => (share * Math.PI) / 2);
  return mirrored([
    ...edges(length - corner).map((z) => [width, z]),
    ...bend.map((angle) => [width - corner + corner * Math.cos(angle), corner - length - corner * Math.sin(angle)]),
    ...edges(width - corner).map((x) => [x, -length]),
    ...bend.map((angle) => [corner - width - corner * Math.sin(angle), corner - length - corner * Math.cos(angle)]),
  ]);
}
