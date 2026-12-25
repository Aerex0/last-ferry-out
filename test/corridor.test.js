import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MODELS } from '../src/assets/manifest.js';
import { VIEW } from '../src/config.js';
import { createRandom } from '../src/core/math.js';
import { matrixOf } from '../src/world/photos/scannedModels.js';
import { legAt, LAP_LENGTH } from '../src/world/route.js';
import { allKinds, SCENERY } from '../src/world/scenery/index.js';
import { addSetPieces } from '../src/world/scenery/setPieces.js';
import { firstChunk } from '../src/world/streaming.js';
import { ZONES } from '../src/world/zones.js';

const ROAD_EDGE = 7.6;
const CAMERA_EDGE = 7;
const CAR_HEIGHT = 2.2;
const CAMERA_HEIGHT = 9;
const GROUND_CLUTTER = 0.25;
const FLAT_OR_GLOWING = new Set(['contact', 'smoke', 'flame', 'glow', 'shaft', 'sign', 'portal', 'cascade']);
const OVERHEAD = new Set(['tubes', 'rib', 'buckledRib', 'brokenRib', 'bayRib', 'jetFans', 'laneOpen', 'laneClosed']);

const materials = new Proxy({}, { get: () => null });
const kinds = allKinds({ materials, uniforms: {}, models: { materialFor: () => null } });
const vertex = new THREE.Vector3();

const reader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** The corner points of a scanned prop, in its middle level of detail. */
async function cornersOf(scan) {
  const corners = await Promise.all(scan.map(async ([name, place = {}]) => {
    const file = await readFile(new URL(`../assets/${MODELS[name].file.url}`, import.meta.url));
    const { scene } = await reader.parseAsync(new Uint8Array(file).buffer, '');
    return [...scene.children[1].geometry.attributes.position.clone().applyMatrix4(matrixOf(place)).array];
  }));
  return new THREE.Float32BufferAttribute(corners.flat(), 3);
}

const outlines = new Map(await Promise.all(
  Object.entries(kinds).map(async ([name, { geometry, levels, scan }]) => [name, scan ? await cornersOf(scan) : (geometry ?? levels[0]).attributes.position]),
));

/** Calls visit(kind, place, index) for every prop of every chunk on one lap, and of those behind the start. */
function visitProps(visit) {
  for (let index = firstChunk(0); index * VIEW.chunkLength < LAP_LENGTH; index++) {
    const random = createRandom(index * 7919 + 1013);
    const chunkEnd = (index + 1) * VIEW.chunkLength;
    for (let from = index * VIEW.chunkLength; from < chunkEnd; ) {
      const { leg, start, end } = legAt(from);
      const to = Math.min(end, chunkEnd);
      const chunk = {
        index, from, to, length: to - from, zone: leg.zone, legStart: start, legEnd: end, random,
        yaw: () => 0,
        point: (s, x, y) => new THREE.Vector3(x, y, -s),
        add: (kind, place) => visit(kind, place, index),
        every(spacing, place) {
          for (let s = Math.ceil(this.from / spacing) * spacing; s < this.to; s += spacing) place(s);
        },
        fire() {},
        building() {},
      };
      SCENERY[ZONES[leg.zone].scenery].build(chunk);
      addSetPieces(chunk);
      from = to;
    }
  }
}

const toMatrix = ({ x, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = 1, sz = 1 }) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), new THREE.Vector3(sx, sy, sz));

/** Calls visit(kind, x, y, s) for every vertex of every prop on one lap, on a straightened road. */
function visitVertices(visit) {
  visitProps((kind, place) => {
    if (FLAT_OR_GLOWING.has(kind)) return;
    const position = outlines.get(kind);
    const matrix = place.on ? toMatrix(place.on).multiply(toMatrix(place)) : toMatrix(place);
    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i).applyMatrix4(matrix);
      visit(kind, vertex.x, vertex.y, place.s ?? place.on.s);
    }
  });
}

test('scenery stays off the road and out of the camera path for a whole lap', () => {
  const intruders = new Set();
  visitVertices((kind, x, y, s) => {
    const edge = y < CAR_HEIGHT ? ROAD_EDGE : CAMERA_EDGE;
    if (y < GROUND_CLUTTER || y > CAMERA_HEIGHT || Math.abs(x) >= edge || OVERHEAD.has(kind)) return;
    intruders.add(`${kind} at ${Math.round(s)}`);
  });
  assert.deepEqual([...intruders], []);
});

test('the street goes on behind the start', () => {
  const behind = new Set();
  visitProps((kind, _place, index) => index < 0 && behind.add(kind));
  assert.ok(behind.has('awning') && behind.has('treeWood'), [...behind].join());
});

test('every chunk has room for all its props', () => {
  const counts = new Map();
  visitProps((kind, _place, index) => counts.set(`${kind} ${index}`, (counts.get(`${kind} ${index}`) ?? 0) + 1));
  const crowded = [...counts].filter(([key, count]) => count > kinds[key.split(' ')[0]].perChunk);
  assert.deepEqual(crowded, []);
});
