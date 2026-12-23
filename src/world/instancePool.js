import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { SLOT_COUNT } from './streaming.js';

const COLOR_SIZE = 3;
const MATRIX_SIZE = 16;
const WHITE = new THREE.Color(1, 1, 1);

const createBlock = (capacity, size) =>
  Array.from({ length: SLOT_COUNT }, () => new Float32Array(capacity * size));

const copy = (source, target, offset, length) => {
  for (let i = 0; i < length; i++) target[offset + i] = source[i];
};

/**
 * Shared InstancedMeshes with a fixed block of instances per chunk slot. `compose` packs the
 * blocks of the visible slots into each mesh, so unused capacity is never drawn.
 * Options per kind: `nearOnly` skips distant chunks; `coarse` marks the simple twin of a nearOnly
 * kind: the main view draws it only beyond the near chunks, shadows and reflections use it everywhere.
 */
export function createInstancePool(scene, mainCamera) {
  const kinds = new Map();

  const define = (name, options) => {
    const { geometry, material, perChunk, attributes = {} } = options;
    const capacity = perChunk * SLOT_COUNT;
    const own = geometry.index ? geometry.clone() : mergeVertices(geometry);
    const streams = Object.entries(attributes).map(([attribute, size]) => {
      const buffer = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
      buffer.setUsage(THREE.DynamicDrawUsage);
      own.setAttribute(attribute, buffer);
      return { size, buffer, blocks: createBlock(perChunk, size) };
    });
    const mesh = new THREE.InstancedMesh(own, material, capacity);
    mesh.name = name;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, WHITE);
    mesh.castShadow = Boolean(options.castShadow);
    mesh.receiveShadow = Boolean(options.receiveShadow);
    if (options.depthMaterial) mesh.customDepthMaterial = options.depthMaterial;
    if (options.reflected) mesh.layers.enable(1);
    mesh.renderOrder = options.renderOrder ?? (options.nearOnly ? -2 : 0);
    mesh.frustumCulled = !options.unbounded;
    mesh.boundingSphere = new THREE.Sphere();
    mesh.count = 0;
    mesh.visible = false;
    scene.add(mesh);
    const kind = {
      mesh,
      perChunk,
      nearOnly: Boolean(options.nearOnly),
      coarse: Boolean(options.coarse),
      drawn: { main: 0, all: 0 },
      counts: new Int32Array(SLOT_COUNT),
      matrices: createBlock(perChunk, MATRIX_SIZE),
      colors: createBlock(perChunk, COLOR_SIZE),
      streams,
    };
    if (kind.coarse) splitByPass(kind);
    kinds.set(name, kind);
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

  const add = (name, slot, matrix, color = WHITE, values = null) => {
    const kind = kinds.get(name);
    const index = kind.counts[slot];
    if (index >= kind.perChunk) return;
    matrix.toArray(kind.matrices[slot], index * MATRIX_SIZE);
    color.toArray(kind.colors[slot], index * COLOR_SIZE);
    let read = 0;
    for (const stream of kind.streams) {
      for (let i = 0; i < stream.size; i++) stream.blocks[slot][index * stream.size + i] = values[read++];
    }
    kind.counts[slot] = index + 1;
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
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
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

  const composeKind = (kind, slots, slotCount, nearCount) => {
    const { mesh } = kind;
    const usable = kind.nearOnly ? Math.min(slotCount, nearCount) : slotCount;
    let total = 0;
    for (let i = 0; i < usable; i++) {
      const slot = slots[kind.coarse ? (i + nearCount) % usable : i];
      if (kind.coarse && i === usable - nearCount) kind.drawn.main = total;
      const count = kind.counts[slot];
      if (!count) continue;
      copy(kind.matrices[slot], mesh.instanceMatrix.array, total * MATRIX_SIZE, count * MATRIX_SIZE);
      copy(kind.colors[slot], mesh.instanceColor.array, total * COLOR_SIZE, count * COLOR_SIZE);
      for (const stream of kind.streams) {
        copy(stream.blocks[slot], stream.buffer.array, total * stream.size, count * stream.size);
      }
      total += count;
    }
    kind.drawn.all = total;
    if (!nearCount) kind.drawn.main = total;
    mesh.count = total;
    mesh.visible = total > 0;
    if (!total) return;
    markUpdated(mesh.instanceMatrix, total * MATRIX_SIZE);
    markUpdated(mesh.instanceColor, total * COLOR_SIZE);
    for (const stream of kind.streams) markUpdated(stream.buffer, total * stream.size);
    updateBounds(kind);
  };

  /** `slots` is ordered nearest first; `nearOnly` kinds use just the first `nearCount`. */
  const compose = (slots, slotCount, nearCount) => {
    for (const kind of kinds.values()) composeKind(kind, slots, slotCount, nearCount);
  };

  return { define, add, clearSlot, compose };
}
