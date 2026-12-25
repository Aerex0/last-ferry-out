import * as THREE from 'three';
import { ROAD } from '../../config.js';
import { lerp } from '../../core/math.js';
import { box, merge, paint } from '../geometry.js';
import { createGiant } from '../landmarks/giant.js';
import { pipe } from '../organic.js';
import { SECTION } from '../tunnelSection.js';
import { BAY_WALL, BAYS } from './course.js';
import { liningGeometry } from './lining.js';
import { bend, createSite } from './site.js';

const WALL = ROAD.tunnelWall;
const [, CEILING] = SECTION[1];
/** Metres along the road over which a lay-by opens and closes. */
const OPENING = 3.4;
const CLOSING = 2.6;
const STEP = 3;
/** The floor begins at the kerb and rises over it. */
const FLOOR = { from: 7.63, flat: 7.95, y: 0.156 };

const CONCRETE = { hex: '#8b867a', photo: 'concrete' };
const TARMAC = { hex: '#3b3d3e', photo: 'roofing' };
const YELLOW = '#c79214';
const BLACK = '#17181a';
const ORANGE = '#c2521a';

/** A lay-by seen from above, from where it leaves the wall to where it meets it again: [metres, metres from the middle of the road]. */
function planOf({ from, to }) {
  const [first, last] = [from + OPENING, to - CLOSING];
  const steps = Math.round((last - first) / STEP);
  return [[from, WALL], ...Array.from({ length: steps + 1 }, (_, i) => [lerp(first, last, i / steps), BAY_WALL]), [to, WALL]];
}

const turnedFor = (side, quad) => (side < 0 ? quad : [...quad].reverse());

function lining(bay) {
  const { side } = bay;
  const plan = planOf(bay);
  // The tiles of the back wall lie where they would on the wall of the tunnel.
  let along = bay.from + OPENING - Math.hypot(OPENING, BAY_WALL - WALL);
  return plan.slice(1).flatMap(([to, farTo], i) => {
    const [from, farFrom] = plan[i];
    const length = Math.hypot(to - from, farTo - farFrom);
    const normal = [(-side * (to - from)) / length, 0, (farFrom - farTo) / length];
    const wall = (metres, x, y, reach) => ({ at: [side * x, y, metres], normal, around: y, along: along + reach });
    const ceiling = (metres, x) => ({ at: [side * x, CEILING, metres], normal: [0, -1, 0], around: CEILING + x - WALL });
    const quads = [
      turnedFor(side, [wall(from, farFrom, 0, 0), wall(to, farTo, 0, length), wall(to, farTo, CEILING, length), wall(from, farFrom, CEILING, 0)]),
      turnedFor(side, [ceiling(from, farFrom), ceiling(to, farTo), ceiling(to, WALL), ceiling(from, WALL)]),
    ];
    along += length;
    return quads;
  });
}

function floor(bay, origin) {
  const plan = planOf(bay);
  const corners = plan.slice(1).flatMap(([to, farTo], i) => {
    const [from, farFrom] = plan[i];
    const [a, b, c, d] = [[FLOOR.from, 0.01, from], [FLOOR.from, 0.01, to], [FLOOR.flat, FLOOR.y, to], [FLOOR.flat, FLOOR.y, from]];
    const [e, f] = [[farTo, FLOOR.y, to], [farFrom, FLOOR.y, from]];
    return [[a, b, c], [a, c, d], [d, c, e], [d, e, f]].flatMap((face) => (bay.side > 0 ? [...face].reverse() : face));
  });
  const plate = new THREE.BufferGeometry();
  plate.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap(([x, y, metres]) => [bay.side * x, y, origin - metres]), 3));
  plate.computeVertexNormals();
  return paint(plate, TARMAC);
}

/** A concrete frame around the opening with worn warning stripes, and what hangs on the back wall. */
function fittings({ from, to, side }, origin) {
  const at = (metres) => origin - metres;
  const [face, deep] = [side * (WALL - 0.07), side * (WALL + 0.18)];
  const parts = [];
  const beams = Math.ceil((to - from) / STEP);
  for (let i = 0; i < beams; i++) {
    const metres = from + ((i + 0.5) / beams) * (to - from);
    parts.push(box(0.5, 0.26, (to - from) / beams + 0.02, deep, 4.25, at(metres), CONCRETE), box(0.02, 0.17, (to - from) / beams, face - side * 0.01, 4.22, at(metres), BLACK));
    for (const share of [-0.36, -0.03, 0.3]) parts.push(box(0.03, 0.17, 0.5, face - side * 0.01, 4.22, at(metres + share * STEP), YELLOW));
  }
  for (const metres of [from - 0.05, to + 0.05]) {
    parts.push(box(0.5, 4.14, 0.42, deep, 2.07, at(metres), CONCRETE));
    for (let i = 0; i < 8; i++) parts.push(box(0.54, 0.22, 0.46, deep, 0.36 + i * 0.22, at(metres), i % 2 ? BLACK : YELLOW));
  }
  const back = side * (BAY_WALL - 0.04);
  const middle = from + 13;
  parts.push(
    box(0.42, 2.05, 0.9, back - side * 0.2, 1.18, at(middle), ORANGE), box(0.03, 0.9, 0.62, back - side * 0.42, 1.3, at(middle), '#1b1e1f'),
    box(0.16, 0.5, 1, back - side * 0.1, 2.62, at(middle), '#d9e2dc', 0.32), box(0.02, 0.2, 0.66, back - side * 0.19, 2.62, at(middle), ORANGE, 0.1),
  );
  const cable = (y, radius) => pipe([[back - side * 0.06, y, at(from + 5)], [back - side * 0.06, y - 0.05, at((from + to) / 2)], [back - side * 0.06, y, at(to - 4)]], radius, '#565b58', { sides: 6, steps: 14 });
  parts.push(cable(3.3, 0.05), cable(3.12, 0.035), cable(3.02, 0.035));
  return parts;
}

/** The lay-bys: rooms beside the road with walls like the tunnel's, a floor over the kerb and a frame. */
export function createBays(ctx, { shell, prop }) {
  const sites = BAYS.map((bay) => {
    const origin = (bay.from + bay.to) / 2;
    const room = new THREE.Mesh(bend(ctx.track, origin, liningGeometry(lining(bay), origin)), shell);
    room.layers.enable(1);
    const group = new THREE.Group().add(room, createGiant(bend(ctx.track, origin, merge([floor(bay, origin), ...fittings(bay, origin)])), prop));
    return createSite(ctx, group, bay);
  });
  return { update: (playerS) => sites.forEach((site) => site.update(playerS)) };
}
