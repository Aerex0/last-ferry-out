import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { VIEW } from '../src/config.js';
import { createRandom } from '../src/core/math.js';
import { legAt, LAP_LENGTH } from '../src/world/route.js';
import { allKinds, SCENERY } from '../src/world/scenery/index.js';
import { addSetPieces } from '../src/world/scenery/setPieces.js';
import { ZONES } from '../src/world/zones.js';

const ROAD_EDGE = 7.6;
const CAMERA_EDGE = 7;
const CAR_HEIGHT = 2.2;
const CAMERA_HEIGHT = 7;
const GROUND_CLUTTER = 0.25;
const FLAT_OR_GLOWING = new Set(['contact', 'litter', 'smoke', 'flame', 'glow', 'shaft', 'sign', 'portal']);
const OVERHEAD = new Set(['breach', 'strip', 'rib', 'brokenRib']);

const materials = new Proxy({}, { get: () => null });
const kinds = allKinds({ materials, uniforms: {} });
const matrix = new THREE.Matrix4();
const rotation = new THREE.Quaternion();
const vertex = new THREE.Vector3();

/** Calls visit(kind, x, y, s) for every vertex of every prop on one lap, on a straightened road. */
function visitLap(visit) {
  const add = (kind, { s, x, y = 0, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = 1, sz = 1 }) => {
    if (FLAT_OR_GLOWING.has(kind)) return;
    const { position } = kinds[kind].geometry.attributes;
    rotation.setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
    matrix.compose(new THREE.Vector3(x, y, 0), rotation, new THREE.Vector3(sx, sy, sz));
    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i).applyMatrix4(matrix);
      visit(kind, vertex.x, vertex.y, s);
    }
  };
  for (let from = 0; from < LAP_LENGTH; ) {
    const { leg, start, end } = legAt(from);
    const index = Math.floor(from / VIEW.chunkLength);
    const to = Math.min(end, (index + 1) * VIEW.chunkLength);
    const chunk = {
      index, from, to, length: to - from, zone: leg.zone, legStart: start, legEnd: end,
      random: createRandom(index * 7919 + 1013),
      yaw: () => 0,
      point: (s, x, y) => new THREE.Vector3(x, y, -s),
      add,
      every(spacing, place) {
        for (let s = Math.ceil(from / spacing) * spacing; s < to; s += spacing) place(s);
      },
      fire() {},
      building() {},
    };
    SCENERY[ZONES[leg.zone].scenery].build(chunk);
    addSetPieces(chunk);
    from = to;
  }
}

test('scenery stays off the road and out of the camera path for a whole lap', () => {
  const intruders = new Set();
  visitLap((kind, x, y, s) => {
    const edge = y < CAR_HEIGHT ? ROAD_EDGE : CAMERA_EDGE;
    if (y < GROUND_CLUTTER || y > CAMERA_HEIGHT || Math.abs(x) >= edge || OVERHEAD.has(kind)) return;
    intruders.add(`${kind} at ${Math.round(s)}`);
  });
  assert.deepEqual([...intruders], []);
});
