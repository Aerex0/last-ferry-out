import * as THREE from 'three';
import { createRandom, lerp, smoothstep } from '../../core/math.js';
import { noise } from '../noise.js';

/** The hill over the tunnel in its own space: x to the right of the portal, y up, z = -d for d metres behind the wall of the portal. */
export const HILL = { halfWidth: 235, depth: 180, topX: 26 };
const COLUMNS = 132;
const ROWS = 78;
/** Height above the foot along the way up: [metres behind the wall, height]. */
const CLIMB = [[0, 0], [2, 0.4], [7, 7], [15, 14], [26, 22], [45, 32], [72, 47], [105, 63], [135, 70], [180, 65]];
const LEDGE = 7;

function climbAt(d) {
  const i = Math.max(1, CLIMB.findIndex(([at]) => at >= d));
  const [[from, low], [to, high]] = [CLIMB[i - 1], CLIMB[i]];
  return lerp(low, high, (d - from) / (to - from));
}

/** Top of the wall that holds the foot of the hill back beside and above the portal. */
function wallTop(x) {
  const ax = Math.abs(x);
  if (ax < 15) return lerp(11.6, 9.3, smoothstep(12.5, 15, ax));
  return Math.max(0, ax < 30 ? lerp(9.3, 4.2, (ax - 15) / 15) : lerp(4.2, -1, (ax - 30) / 12));
}

/** 1 along crests, 0 in the gullies between them. */
const crest = (x, z) => 1 - Math.abs(2 * noise(x, z) - 1);

/** How much bare rock there is, from 0 to 1: most of it in the cutting above the portal. */
export const rockAt = (x, d) => smoothstep(0.52, 0.72, noise(x / 23 + 7.3, d / 19) + 0.34 * smoothstep(42, 4, Math.hypot(x * 0.7, d)));

/** Height of the ground above the road. */
export function groundAt(x, d) {
  const across = 1 / (1 + ((x - HILL.topX) / 178) ** 4);
  const settled = smoothstep(0.5, 9, d);
  const spurs = (crest(x / 47 + noise(x / 60, d / 60) * 0.7, d / 130) - 0.5) * 17 * smoothstep(8, 60, d) * smoothstep(HILL.depth, 90, d);
  const smooth = climbAt(d) * across + (noise(x / 41, d / 37) - 0.5) * 12 * smoothstep(6, 50, d) + spurs;
  const broken = smooth + noise(x / 15, d / 21) * 9;
  const step = broken / LEDGE - Math.floor(broken / LEDGE);
  const ledges = smooth + (smoothstep(0.35, 0.8, step) - step) * LEDGE * 0.8;
  const crags = (crest(x / 9, d / 7) - 0.5) * 3 + (noise(x / 3.4, d / 2.9) - 0.5) * 2.4;
  const rock = rockAt(x, d);
  return wallTop(x) * smoothstep(HILL.depth * 1.2, 0, d) + lerp(smooth, ledges, rock * settled) + settled * lerp((noise(x / 6, d / 6) - 0.5) * 1.6, crags, rock);
}

/** The ground as a mesh, finest close to the portal. */
export function createHillGeometry() {
  const position = [];
  const rock = [];
  const index = [];
  for (let row = 0; row <= ROWS; row++) {
    const d = -0.4 + (HILL.depth + 0.4) * (row / ROWS) ** 1.75;
    for (let column = 0; column <= COLUMNS; column++) {
      const share = (column / COLUMNS) * 2 - 1;
      const x = Math.sign(share) * Math.abs(share) ** 1.45 * HILL.halfWidth;
      position.push(x, row === 0 ? groundAt(x, 0) - 3 : groundAt(x, d), -d);
      rock.push(rockAt(x, d));
      if (row === ROWS || column === COLUMNS) continue;
      const corner = row * (COLUMNS + 1) + column;
      index.push(corner, corner + 1, corner + COLUMNS + 2, corner, corner + COLUMNS + 2, corner + COLUMNS + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('aGround', new THREE.Float32BufferAttribute(rock, 1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Rows of houses on terraces: [metres behind the wall, from x, to x]. */
const TERRACES = [[34, 58, 150], [38, -140, -52], [66, -118, -28], [78, 62, 168], [98, -70, 2]];

/** Where houses stand: { x, y, d }, sunk to the lowest ground under their fronts. */
export function houseSites() {
  const random = createRandom(67);
  return TERRACES.flatMap(([d, from, to]) => {
    const sites = [];
    for (let x = from; x < to; x += 10 + random() * 9) {
      const place = { x, d: d + random() * 7 };
      sites.push({ ...place, y: Math.min(...[-5, 0, 5].map((along) => groundAt(x + along, place.d))) - 0.4 });
    }
    return sites;
  });
}

/**
 * Where trees and bushes stand: { x, y, d, size, draw }. Trees keep off bare rock and out of the view of the houses; bushes
 * grow everywhere, thickest over the edge of the wall.
 */
export function plantSites(trees, bushes, houses) {
  const random = createRandom(29);
  const spot = (reach, from, to) => ({ x: (random() - 0.5) * reach, d: from + random() ** 1.3 * (to - from), draw: random() });
  const isTaken = ({ x, d }) => houses.some((house) => Math.abs(house.x - x) < 7 && house.d - d < 5 && house.d - d > -13);
  const grow = (count, reach, sizes, isGood) => {
    const sites = [];
    while (sites.length < count) {
      const site = spot(reach, 7, HILL.depth - 20);
      if (isTaken(site) || !isGood(site)) continue;
      sites.push({ ...site, y: groundAt(site.x, site.d), size: lerp(...sizes, random()) });
    }
    return sites;
  };
  const edge = Array.from({ length: Math.round(bushes / 6) }, () => {
    const { x, draw } = spot(76, 0, 1);
    const d = 1 + random() * 5;
    return { x, d, draw, y: groundAt(x, d), size: lerp(0.24, 0.42, random()) };
  });
  return {
    trees: grow(trees, HILL.halfWidth * 1.3, [0.8, 1.5], ({ x, d, draw }) => rockAt(x, d) < 0.35 + draw * 0.3),
    bushes: [...edge, ...grow(bushes - edge.length, HILL.halfWidth, [0.32, 0.66], ({ x, d, draw }) => rockAt(x, d) < 0.5 + draw * 0.6)],
  };
}
