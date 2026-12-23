import * as THREE from 'three';

const REFLECTION_LAYER = 1;

/** Every obstacle, fragment and falling piece in one draw call: refilled each frame between begin() and end(). */
export function createPartPool(scene, meshes, material, capacity = 900) {
  const geometries = Object.values(meshes);
  const vertices = geometries.reduce((total, { attributes }) => total + attributes.position.count, 0);
  const batch = new THREE.BatchedMesh(capacity, vertices, 0, material);
  batch.sortObjects = false;
  batch.frustumCulled = false;
  batch.castShadow = batch.receiveShadow = true;
  batch.layers.enable(REFLECTION_LAYER);
  const ids = {};
  for (const [name, geometry] of Object.entries(meshes)) {
    geometry.computeBoundingBox();
    ids[name] = batch.addGeometry(geometry);
  }
  const anyGeometry = Object.values(ids)[0];
  const blank = new THREE.Color();
  for (let i = 0; i < capacity; i++) {
    batch.addInstance(anyGeometry);
    batch.setColorAt(i, blank);
    batch.setVisibleAt(i, false);
  }
  scene.add(batch);
  let used = 0;
  let shown = 0;

  return {
    /** Bounding box of one unscaled mesh. */
    bounds: (name) => meshes[name].boundingBox,

    begin() {
      used = 0;
    },

    add(name, matrix, color) {
      if (used === capacity) return;
      batch.setGeometryIdAt(used, ids[name]);
      batch.setMatrixAt(used, matrix);
      batch.setColorAt(used, color);
      batch.setVisibleAt(used, true);
      used += 1;
    },

    end() {
      for (let i = used; i < shown; i++) batch.setVisibleAt(i, false);
      shown = used;
    },
  };
}
