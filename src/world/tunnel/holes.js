import * as THREE from 'three';
import { createRandom } from '../../core/math.js';
import { cover, merge, paint } from '../geometry.js';
import { createGiant } from '../landmarks/giant.js';
import { noise } from '../noise.js';
import { GAP_SPACING, gapX } from '../roadLayout.js';
import { vaultAt } from '../tunnelSection.js';
import { bentBar, brokenFaces } from './brokenConcrete.js';
import { CUT, HOLES, TUNNEL } from './course.js';
import { HOLE, holeEdge } from './hole.js';
import { bend, createSite } from './site.js';

const STEPS = 120;
const BAR_SPACING = 0.36;
const RIM = { hex: '#a9a296', photo: 'rubble', glow: 0.03 };
/** The broken edge: [metres above the inside of the vault, how far back it lies as a share of the hole, how rough it is there] */
const LAYERS = [[-0.005, 0, 0], [0.1, 0.012, 0.03], [0.24, 0.035, 0.05], [0.42, 0.06, 0.05], [0.95, 0.17, 0.04]];

/** The shaft through the hill: half its width and length at the foot, metres above the vault at which it begins, and its height. */
const SHAFT = { halfX: 4.2, halfZ: 6.6, foot: 0.8, height: 9, sides: 44, rings: 13 };
const ROCK = { hex: '#5d5245', photo: 'rubble' };
const EARTH = { hex: '#43392e', photo: 'earth' };

const heightOf = (x) => vaultAt(Math.min(9.1, Math.max(-9.1, x))).y;
const lumps = (x, y, z) => Math.sin(x * 1.3 + y * 0.9) * Math.cos(z * 1.1 - y * 0.7) * 0.6 + Math.sin(x * 3.1 - z * 2.7 + y * 2.3) * 0.3 + Math.sin(x * 6.7 + y * 5.9 + z * 5.1) * 0.13;

/** The edge of a hole as [x, z] from its middle. */
function edgeAt(i, share) {
  const angle = (i / STEPS) * Math.PI * 2;
  const reach = holeEdge(angle) * share;
  return [Math.sin(angle) * HOLE.across * reach, -Math.cos(angle) * HOLE.along * reach];
}

const OUTLINE = Array.from({ length: STEPS }, (_, i) => edgeAt(i, 1.02));

/** Where the line `axis` = value crosses the edge of the hole: the first and the last place, measured along the other axis. */
function crossings(axis, value) {
  const found = OUTLINE.flatMap((from, i) => {
    const to = OUTLINE[(i + 1) % STEPS];
    if ((from[axis] < value) === (to[axis] < value)) return [];
    return [from[1 - axis] + ((to[1 - axis] - from[1 - axis]) * (value - from[axis])) / (to[axis] - from[axis])];
  });
  return found.length ? [Math.min(...found), Math.max(...found)] : [];
}

/** The steel mesh that held the lining. `place` moves [x, metres above the vault, z] from the middle of the hole into the tunnel. */
function bars(random, axis, half, place, turn) {
  const count = Math.floor((half * 2) / BAR_SPACING);
  return Array.from({ length: count }, (_, i) => -half + (i + 0.5) * BAR_SPACING).flatMap((value) =>
    crossings(axis, value).flatMap((at, end) => {
      if (random() < 0.15) return [];
      const inward = (end ? -1 : 1) * turn;
      const [x, z] = axis === 0 ? [value, at] : [at, value];
      return [bentBar(random, place(x, 0.2, z), axis === 0 ? [0, 0, inward] : [inward, 0, 0], 0.2 + random() ** 2 * 1.6)];
    }));
}

function rim(place) {
  const corner = (i, k) => {
    const [up, back, rough] = LAYERS[k];
    const [x, z] = edgeAt(i % STEPS, 1 + back + (noise((i % STEPS) / 1.7, k * 7.3) - 0.5) * rough);
    return place(x, up + (noise((i % STEPS) / 2.3, k * 3.1 + 40) - 0.5) * rough, z);
  };
  const steps = Array.from({ length: STEPS }, (_, i) => i);
  return brokenFaces(steps.flatMap((i) => LAYERS.slice(1).map((_, k) => [corner(i, k), corner(i + 1, k), corner(i + 1, k + 1), corner(i, k + 1)])), RIM);
}

/** Earth and rock that get lighter towards the sky. */
function shaft(place) {
  const { halfX, halfZ, foot, height, sides, rings } = SHAFT;
  const point = (ring, side) => {
    const angle = (side / sides) * Math.PI * 2;
    const rise = (ring / rings) ** 1.25 * height;
    const narrowing = 1 - 0.3 * (rise / height);
    const [x, z] = [Math.cos(angle) * halfX * narrowing, Math.sin(angle) * halfZ * narrowing];
    const push = 1 + (ring === 0 ? 0.02 : 0.16) * lumps(x, rise, z);
    return place(x * push, foot + rise, z * push);
  };
  const corners = [];
  const looks = [];
  for (let ring = 0; ring < rings; ring++) {
    for (let side = 0; side < sides; side++) {
      const [a, b, c, d] = [point(ring, side), point(ring, side + 1), point(ring + 1, side), point(ring + 1, side + 1)];
      for (const triangle of [[a, b, c], [b, d, c]]) {
        corners.push(...triangle);
        const [x, y, z] = triangle[0];
        looks.push({ ...(lumps(x * 0.6, y, z * 0.6) > 0.15 ? ROCK : EARTH), glow: 0.012 + 0.13 * ((ring + 0.5) / rings) ** 1.9 });
      }
    }
  }
  const walls = new THREE.BufferGeometry();
  walls.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
  walls.computeVertexNormals();
  const painted = paint(walls, EARTH);
  looks.forEach((look, i) => cover(painted.attributes, i * 3, i * 3 + 3, look));
  return painted;
}

/** One hole in road space, built to the curve of the vault. Every other one is turned round, as in the material of the shell. */
function hole(metres, origin) {
  const index = Math.floor((TUNNEL.start + metres) / GAP_SPACING);
  const middle = gapX(index);
  const centre = origin - ((index + 0.5) * GAP_SPACING - TUNNEL.start);
  const turn = index % 2 ? -1 : 1;
  const random = createRandom(index);
  const place = (x, up, z) => [middle + turn * x, heightOf(middle + turn * x) + up, centre + turn * z];
  const daylight = paint(new THREE.CircleGeometry(8, 20).rotateX(Math.PI / 2).translate(middle, heightOf(middle) + SHAFT.foot + SHAFT.height - 0.7, centre), '#e6f1f2', 0.42);
  return [rim(place), shaft(place), daylight, ...bars(random, 0, HOLE.across * 1.3, place, turn), ...bars(random, 1, HOLE.along * 1.3, place, turn)];
}

/** The holes in the vault with their torn edges, bare steel and a shaft up to the sky: one mesh before the open cut and one behind it. */
export function createHoles(ctx, { prop }) {
  const sites = [HOLES.filter((at) => at < CUT.from), HOLES.filter((at) => at > CUT.to)].map((places) => {
    const [from, to] = [Math.min(...places), Math.max(...places)];
    const origin = (from + to) / 2;
    return createSite(ctx, createGiant(bend(ctx.track, origin, merge(places.flatMap((at) => hole(at, origin)))), prop), { from, to });
  });
  return { update: (playerS) => sites.forEach((site) => site.update(playerS)) };
}
