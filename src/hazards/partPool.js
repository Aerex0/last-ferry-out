import * as THREE from 'three';

const REFLECTION_LAYER = 1;
/** How many times its own size away a part changes to its middle and to its coarse level of detail. */
const NEAR = 9;
const FAR = 32;
/** Beyond this many times its own size a part covers about a pixel. */
const VANISHED = 700;
/** What flies shrinks when it is less than this many times its own size away, so that it never fills the view. */
const LENS_GAP = 5;

const levelsOf = (mesh) => (Array.isArray(mesh) ? mesh : [mesh]);

function indexed(geometry) {
  if (geometry.index) return geometry;
  const { count } = geometry.attributes.position;
  return geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: count }, (_, i) => i), 1));
}

/**
 * Every obstacle, fragment and falling piece in one draw call: refilled each frame between begin() and end(). A mesh is
 * a geometry, or its levels of detail from fine to coarse.
 */
export function createPartPool({ scene, camera }, meshes, material, capacity = 1600) {
  const all = Object.values(meshes).flatMap(levelsOf).map(indexed);
  const total = (count) => all.reduce((sum, geometry) => sum + count(geometry), 0);
  const batch = new THREE.BatchedMesh(
    capacity,
    total(({ attributes }) => attributes.position.count),
    total(({ index }) => index.count),
    material,
  );
  batch.sortObjects = false;
  batch.frustumCulled = false;
  batch.castShadow = batch.receiveShadow = true;
  batch.layers.enable(REFLECTION_LAYER);
  const kinds = {};
  for (const [name, mesh] of Object.entries(meshes)) {
    const [finest] = levelsOf(mesh);
    finest.computeBoundingBox();
    finest.computeBoundingSphere();
    kinds[name] = { ids: levelsOf(mesh).map((geometry) => batch.addGeometry(geometry)), box: finest.boundingBox, radius: finest.boundingSphere.radius };
  }
  const anyGeometry = Object.values(kinds)[0].ids[0];
  const blank = new THREE.Color();
  for (let i = 0; i < capacity; i++) {
    batch.addInstance(anyGeometry);
    batch.setColorAt(i, blank);
    batch.setVisibleAt(i, false);
  }
  scene.add(batch);
  const place = new THREE.Vector3();
  const eye = new THREE.Vector3();
  let used = 0;
  let shown = 0;

  const sizesAway = (radius, matrix) => place.setFromMatrixPosition(matrix).distanceTo(eye) / (radius * matrix.getMaxScaleOnAxis());

  const add = (name, matrix, color) => {
    const { ids, radius } = kinds[name];
    const away = sizesAway(radius, matrix);
    if (used === capacity || away > VANISHED) return;
    const level = away < NEAR ? 0 : away < FAR ? 1 : 2;
    batch.setGeometryIdAt(used, ids[Math.min(level, ids.length - 1)]);
    batch.setMatrixAt(used, matrix);
    batch.setColorAt(used, color);
    batch.setVisibleAt(used, true);
    used += 1;
  };

  return {
    /** Bounding box of one unscaled mesh. */
    bounds: (name) => kinds[name].box,

    begin() {
      used = 0;
      eye.setFromMatrixPosition(camera.matrixWorld);
    },

    add,

    /** For what may fly through the camera; changes the matrix. */
    addFlying(name, matrix, color) {
      const room = sizesAway(kinds[name].radius, matrix) / LENS_GAP;
      if (room < 1) matrix.scale(place.setScalar(room));
      add(name, matrix, color);
    },

    end() {
      for (let i = used; i < shown; i++) batch.setVisibleAt(i, false);
      shown = used;
    },
  };
}
