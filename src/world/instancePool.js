import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { SLOT_COUNT } from './streaming.js';

const COLOR_SIZE = 3;
const MATRIX_SIZE = 16;
const WHITE = new THREE.Color(1, 1, 1);
const NOTHING = new THREE.BufferGeometry()
  .setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3))
  .setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(9), 3))
  .setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(6), 2))
  .setIndex([0, 1, 2]);

const createBlock = (capacity, size) =>
  Array.from({ length: SLOT_COUNT }, () => new Float32Array(capacity * size));

const copy = (source, from, target, to, length) => {
  for (let i = 0; i < length; i++) target[to + i] = source[from + i];
};

/** Which chunks a mesh draws, by rank of distance: `from` and `to` name a border of `compose`. */
const EVERYWHERE = { from: 'start', to: 'end' };
const NEAR = { from: 'start', to: 'near' };
const FAR = { from: 'near', to: 'end', isCoarse: true };
const LEVELLED = [NEAR, NEAR, FAR];
/** Up to how many metres from the focus a copy keeps each of its shapes but the last. Scans are so fine that the next shape looks the same sooner. */
const endsOf = ({ scan, nearOnly }) => (nearOnly ? [45] : scan ? [30, 76] : [55, 110]);
/** So many kinds with levels look again in every frame how far away their copies are. */
const REFINED_PER_FRAME = 3;

const rangesOf = ({ scan, levels, nearOnly, coarse }) => {
  if (scan || levels) return nearOnly ? LEVELLED.slice(0, 2) : LEVELLED;
  if (coarse) return [FAR];
  return [nearOnly ? NEAR : EVERYWHERE];
};

/**
 * Shared InstancedMeshes with a fixed block of instances per chunk slot. `compose` packs the
 * blocks of the visible slots into each mesh, so unused capacity is never drawn.
 * Options per kind: `nearOnly` skips distant chunks; `coarse` marks the simple twin of a nearOnly
 * kind: the main view draws it only beyond the near chunks, shadows and reflections use it everywhere.
 * `levels` lists shapes from fine to coarse in place of `geometry`. `scan` marks a scanned prop, which gets its levels through `reshape`.
 * Every copy of such a kind takes the level that fits its own distance, see `refine`.
 */
export function createInstancePool(scene, mainCamera) {
  const kinds = new Map();
  const levelled = [];
  let shown = { slots: [], borders: null };
  let nextRefined = 0;

  const createMesh = (name, options, capacity, range, isLast) => {
    const mesh = new THREE.InstancedMesh(NOTHING, options.material, capacity);
    const castsShadow = Boolean(options.castShadow) && isLast;
    mesh.name = name;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, WHITE);
    mesh.castShadow = castsShadow;
    mesh.receiveShadow = Boolean(options.receiveShadow);
    if (options.depthMaterial) mesh.customDepthMaterial = options.depthMaterial;
    if (options.reflected && isLast) mesh.layers.enable(1);
    mesh.renderOrder = options.renderOrder ?? (range.isCoarse || range === EVERYWHERE ? 0 : -2);
    mesh.frustumCulled = !options.unbounded;
    mesh.boundingSphere = new THREE.Sphere();
    mesh.count = 0;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, range, drawn: { main: 0, all: 0 }, places: new Int32Array(capacity), isReady: false };
  };

  const define = (name, options) => {
    const { geometry, perChunk, attributes = {} } = options;
    const capacity = perChunk * SLOT_COUNT;
    const ranges = rangesOf(options);
    const kind = {
      perChunk,
      counts: new Int32Array(SLOT_COUNT),
      matrices: createBlock(perChunk, MATRIX_SIZE),
      colors: createBlock(perChunk, COLOR_SIZE),
      streams: Object.entries(attributes).map(([attribute, size]) => ({ attribute, size, blocks: createBlock(perChunk, size) })),
      levels: ranges.map((range, i) => createMesh(name, options, capacity, range, i === ranges.length - 1)),
      capacity,
      chosen: options.scan || options.levels ? new Int8Array(capacity) : null,
      ends: endsOf(options),
    };
    for (const level of kind.levels) if (level.range.isCoarse) splitByPass(level);
    kinds.set(name, kind);
    if (kind.chosen) levelled.push(kind);
    if (geometry) setGeometry(kind, kind.levels[0], geometry);
    if (options.levels) reshape(name, options.levels);
  };

  const setGeometry = ({ streams, capacity }, level, geometry) => {
    const own = geometry.index ? geometry.clone() : mergeVertices(geometry);
    level.buffers = streams.map(({ attribute, size }) => {
      const buffer = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
      buffer.setUsage(THREE.DynamicDrawUsage);
      own.setAttribute(attribute, buffer);
      return buffer;
    });
    own.computeBoundingSphere();
    level.mesh.geometry = own;
    level.isReady = true;
  };

  /** Gives a kind with levels of detail its shapes, from fine to coarse: the first, and as many of the last as it has room for. They show from the next `compose` on. */
  const reshape = (name, geometries) => {
    const kind = kinds.get(name);
    kind.levels.forEach((level, i) => setGeometry(kind, level, i ? geometries.at(i - kind.levels.length) : geometries[0]));
  };

  const splitByPass = ({ mesh, drawn }) => {
    mesh.onBeforeRender = (_renderer, _scene, viewer) => {
      mesh.count = viewer === mainCamera ? drawn.main : drawn.all;
    };
    mesh.onBeforeShadow = () => {
      mesh.count = drawn.all;
    };
  };

  const clearSlot = (slot) => {
    for (const kind of kinds.values()) kind.counts[slot] = 0;
  };

  /** Returns its index within the slot, or -1 if there is no room left. */
  const add = (name, slot, matrix, color = WHITE, values = null) => {
    const kind = kinds.get(name);
    const index = kind.counts[slot];
    if (index >= kind.perChunk) return -1;
    matrix.toArray(kind.matrices[slot], index * MATRIX_SIZE);
    color.toArray(kind.colors[slot], index * COLOR_SIZE);
    let read = 0;
    for (const { size, blocks } of kind.streams) {
      for (let i = 0; i < size; i++) blocks[slot][index * size + i] = values[read++];
    }
    kind.counts[slot] = index + 1;
    return index;
  };

  const read = (name, slot, index, target) => target.fromArray(kinds.get(name).matrices[slot], index * MATRIX_SIZE);

  /** Moves something that has been added; it shows at once, wherever it is drawn. */
  const move = (name, slot, index, matrix) => {
    const kind = kinds.get(name);
    matrix.toArray(kind.matrices[slot], index * MATRIX_SIZE);
    for (const { mesh, places } of kind.levels) {
      const place = places[slot * kind.perChunk + index];
      if (place < 0) continue;
      const offset = place * MATRIX_SIZE;
      matrix.toArray(mesh.instanceMatrix.array, offset);
      mesh.instanceMatrix.addUpdateRange(offset, MATRIX_SIZE);
      mesh.instanceMatrix.needsUpdate = true;
    }
  };

  const updateBounds = ({ mesh }) => {
    const array = mesh.instanceMatrix.array;
    const sphere = mesh.boundingSphere;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, maxSize = 0;
    for (let i = 0; i < mesh.count; i++) {
      const o = i * MATRIX_SIZE;
      minX = Math.min(minX, array[o + 12]);
      maxX = Math.max(maxX, array[o + 12]);
      minZ = Math.min(minZ, array[o + 14]);
      maxZ = Math.max(maxZ, array[o + 14]);
      for (let column = 0; column < 3; column++) {
        const c = o + column * 4;
        maxSize = Math.max(maxSize, Math.abs(array[c]) + Math.abs(array[c + 1]) + Math.abs(array[c + 2]));
      }
    }
    const local = mesh.geometry.boundingSphere;
    sphere.center.set((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
    sphere.radius =
      Math.hypot(maxX - minX, maxZ - minZ) / 2 + (local.radius + local.center.length()) * maxSize;
  };

  const markUpdated = (attribute, length) => {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, length);
    attribute.needsUpdate = true;
  };

  /** Adds a run of copies from one slot to a mesh that holds `total` already, and returns how many it holds then. */
  const append = (kind, { mesh, buffers, places }, slot, first, count, total) => {
    for (let i = 0; i < count; i++) places[slot * kind.perChunk + first + i] = total + i;
    copy(kind.matrices[slot], first * MATRIX_SIZE, mesh.instanceMatrix.array, total * MATRIX_SIZE, count * MATRIX_SIZE);
    copy(kind.colors[slot], first * COLOR_SIZE, mesh.instanceColor.array, total * COLOR_SIZE, count * COLOR_SIZE);
    kind.streams.forEach(({ size, blocks }, i) => copy(blocks[slot], first * size, buffers[i].array, total * size, count * size));
    return total + count;
  };

  const appendSlots = (kind, level, slots, from, to, total) => {
    for (let i = from; i < to; i++) total = append(kind, level, slots[i], 0, kind.counts[slots[i]], total);
    return total;
  };

  /** Adds the copies that have chosen this level, or those that have chosen another one. */
  const appendChosen = (kind, level, slots, end, own, total) => {
    const rank = kind.levels.indexOf(level);
    for (let i = 0; i < end; i++) {
      for (let index = 0; index < kind.counts[slots[i]]; index++) {
        const isOwn = kind.chosen[slots[i] * kind.perChunk + index] === rank;
        if (isOwn === own) total = append(kind, level, slots[i], index, 1, total);
      }
    }
    return total;
  };

  const composeLevel = (kind, level, slots, borders) => {
    const { mesh, range, drawn, buffers } = level;
    const reach = kind.levels.at(-1).range.isCoarse ? borders.end : borders.near;
    let total = 0;
    level.places.fill(-1);
    if (level.isReady) total = kind.chosen ? appendChosen(kind, level, slots, reach, true, 0) : appendSlots(kind, level, slots, borders[range.from], borders[range.to], 0);
    drawn.main = total;
    // Shadows and reflections also show what is near in its simple shape: that comes last.
    if (level.isReady && range.isCoarse) total = kind.chosen ? appendChosen(kind, level, slots, reach, false, total) : appendSlots(kind, level, slots, 0, borders.near, total);
    drawn.all = total;
    mesh.count = total;
    mesh.visible = total > 0;
    if (!total) return;
    markUpdated(mesh.instanceMatrix, total * MATRIX_SIZE);
    markUpdated(mesh.instanceColor, total * COLOR_SIZE);
    kind.streams.forEach(({ size }, i) => markUpdated(buffers[i], total * size));
    updateBounds(level);
  };

  /** Chooses the level of every copy by its distance from the focus. Returns whether any of them has changed. */
  const choose = ({ matrices, counts, chosen, perChunk, ends }, slots, focus) => {
    let hasChanged = false;
    for (const slot of slots) {
      for (let index = 0; index < counts[slot]; index++) {
        const away = Math.hypot(matrices[slot][index * MATRIX_SIZE + 12] - focus.x, matrices[slot][index * MATRIX_SIZE + 14] - focus.z);
        let level = 0;
        while (away >= ends[level] * focus.share) level += 1;
        hasChanged ||= chosen[slot * perChunk + index] !== level;
        chosen[slot * perChunk + index] = level;
      }
    }
    return hasChanged;
  };

  const composeKind = (kind) => {
    for (const level of kind.levels) composeLevel(kind, level, shown.slots, shown.borders);
  };

  /**
   * `slots` is ordered nearest first. `borders`: how many of them are `near`, and the `end`. `focus` is the place { x, z } where
   * details show best, and the `share` of the full distances up to which they do.
   */
  const compose = (slots, borders, focus) => {
    shown = { slots: slots.slice(0, borders.end), borders };
    for (const kind of kinds.values()) {
      if (kind.chosen) choose(kind, shown.slots, focus);
      composeKind(kind);
    }
  };

  /** Lets a few kinds with levels follow the focus; called in every frame. */
  const refine = (focus) => {
    for (let i = 0; i < Math.min(REFINED_PER_FRAME, levelled.length); i++) {
      nextRefined = (nextRefined + 1) % levelled.length;
      const kind = levelled[nextRefined];
      if (choose(kind, shown.slots, focus)) composeKind(kind);
    }
  };

  return { define, reshape, add, read, move, clearSlot, compose, refine };
}
