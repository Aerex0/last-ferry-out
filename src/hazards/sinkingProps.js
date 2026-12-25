import * as THREE from 'three';
import { VIEW } from '../config.js';
import { lerp } from '../core/math.js';
import { zoneAt } from '../world/route.js';
import { slotOf } from '../world/streaming.js';
import { stretchAt } from './groundClocks.js';
import { INNER_EDGE, PATTERN, plateAt } from './groundPlates.js';
import { OUTER_EDGE, STRETCHES } from './groundShader.js';

const { length } = PATTERN;
const SIDES = { left: -1, right: 1 };
/** What hangs on the wall of the tunnel does not stand on the ground in front of it. */
const TUNNEL_WALL = 8.85;
/** Anything that begins higher than this, in metres, hangs on something else at the same place along the road. */
const HANGING = 0.5;
/** How things go down: metres, radians by which they lean over, and how fast the jolt throws them up in m/s. */
const WAYS = {
  loose: { deep: [0.7, 1.5], lean: [0.15, 0.5], jump: 2 },
  tall: { deep: [0.3, 1.1], lean: [0.12, 0.38], jump: 0.8 },
  long: { deep: [0.5, 1.1], lean: [0.04, 0.12], jump: 0.5 },
};
const TALL = ['lamp', 'trafficLight', 'tramPole', 'looseWire', 'treeWood', 'treeLeaves', 'palmTall'];
const LONG = ['bus', 'tram', 'container', 'shelter', 'shelterPoster', 'scaffold', 'boat', 'helicopter', 'stallBlue', 'stallRed'];
const WAY_OF = { ...Object.fromEntries(TALL.map((kind) => [kind, WAYS.tall])), ...Object.fromEntries(LONG.map((kind) => [kind, WAYS.long])) };
/** These lie flat on the ground, reach in to about 10 metres from the middle of the road, and are gone as soon as it moves. */
const FLAT = new Set(['contact', 'leafLitter', 'dune']);
const FLAT_REACH = 10;
const SECONDS = 2.5;
const NOTHING = new THREE.Matrix4().makeScale(0, 0, 0);

/** A number from 0 to 1 that belongs to a place, so that everything that stands there moves alike. */
function chanceAt({ s, x }, turn) {
  const value = Math.sin(s * 12.9898 + x * 78.233 + turn * 37.719) * 43758.5453;
  return value - Math.floor(value);
}

const draw = (base, turn, [from, to]) => lerp(from, to, chanceAt(base, turn));

/** Lets what stands beside the road slide into the ground that gives way under it. `standing`: a list of { kind, index, s, x, y } for each chunk slot. */
export function createSinkingProps(track, { clocks, plates }, pool, standing) {
  const taken = Object.fromEntries(Object.keys(SIDES).map((lane) => [lane, new Int32Array(STRETCHES).fill(-1)]));
  const sinking = [];
  const pivot = new THREE.Vector3();
  const beside = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const shift = new THREE.Matrix4();

  const baseOf = (thing, list) => {
    if (thing.y < HANGING) return thing;
    const below = list.filter(({ kind, s, y }) => y < HANGING && Math.abs(s - thing.s) < 0.1 && !FLAT.has(kind));
    return below.sort((a, b) => Math.abs(a.x - thing.x) - Math.abs(b.x - thing.x))[0] ?? thing;
  };

  const plateUnder = ({ kind, s, x }, lane) => {
    const outer = zoneAt(s) === 'tunnel' ? TUNNEL_WALL : OUTER_EDGE;
    const out = x * SIDES[lane];
    if (out < INNER_EDGE || out > outer) return null;
    const plate = plateAt(plates[lane], SIDES[lane] * (FLAT.has(kind) ? Math.min(out, FLAT_REACH) : out), s);
    return plate.isLoose ? plate : null;
  };

  const take = (lane, stretch) => {
    const from = stretch * length;
    const slot = slotOf(Math.floor(from / VIEW.chunkLength));
    const list = standing[slot];
    for (const thing of list) {
      if (thing.s < from || thing.s >= from + length) continue;
      const base = baseOf(thing, list);
      const plate = plateUnder(base, lane);
      if (plate) sinking.push({ ...thing, base, plate, lane, slot, list, way: WAY_OF[base.kind] ?? WAYS.loose, from: pool.read(thing.kind, slot, thing.index, new THREE.Matrix4()) });
    }
  };

  /** Turns `matrix` by an angle around a level axis through the foot of the thing, so that the side `towards` goes down. */
  const lean = ({ s, x }, towards, angle, up) => {
    track.toWorld(s, x, 0, pivot);
    track.toWorld(s, x + 1, 0, beside);
    axis.subVectors(beside, pivot);
    axis.set(Math.cos(towards) * axis.x - Math.sin(towards) * axis.z, 0, Math.sin(towards) * axis.x + Math.cos(towards) * axis.z);
    matrix.makeTranslation(pivot.x, up, pivot.z);
    matrix.multiply(shift.makeRotationAxis(axis, angle));
    matrix.multiply(shift.makeTranslation(-pivot.x, 0, -pivot.z));
  };

  const pose = ({ kind, slot, index, base, way, from }, age) => {
    if (FLAT.has(kind)) return pool.move(kind, slot, index, NOTHING);
    const up = Math.max(way.jump * age - 4.9 * age * age, -draw(base, 1, way.deep));
    // Tall things never lean over the road: turning about the direction of the road by a positive angle leads to its left.
    const outwards = base.x < 0 ? Math.PI / 2 : -Math.PI / 2;
    const towards = way === WAYS.tall ? outwards + (chanceAt(base, 2) - 0.5) * 2 : chanceAt(base, 2) * Math.PI * 2;
    lean(base, towards, draw(base, 3, way.lean) * (1 - Math.exp(-2.2 * age)), up);
    return pool.move(kind, slot, index, matrix.multiply(from));
  };

  return {
    update(playerS) {
      const first = stretchAt(playerS) - STRETCHES / 2;
      for (const lane in SIDES) {
        for (let stretch = first; stretch < first + STRETCHES; stretch++) {
          const at = stretch & (STRETCHES - 1);
          if (taken[lane][at] === stretch || !clocks.isBreaking(stretch, lane)) continue;
          taken[lane][at] = stretch;
          take(lane, stretch);
        }
      }
      for (let i = sinking.length - 1; i >= 0; i--) {
        const thing = sinking[i];
        const age = clocks.ageOf(Math.round((thing.s - thing.plate.s) / length), thing.lane, thing.plate);
        const isStale = standing[thing.slot] !== thing.list;
        if (!isStale && age > 0) pose(thing, Math.min(age, SECONDS));
        if (isStale || age > SECONDS) sinking.splice(i, 1);
      }
    },

    reset() {
      sinking.length = 0;
      for (const lane in SIDES) taken[lane].fill(-1);
    },
  };
}
