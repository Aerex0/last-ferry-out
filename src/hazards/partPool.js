import * as THREE from 'three';
import { createGeometries } from './geometry.js';

const REFLECTION_LAYER = 1;

/**
 * Every obstacle, fragment and falling piece is drawn as parts from these instanced meshes, so the
 * draw call count does not depend on how much is on the road.
 */
export function createPartPool(scene) {
  const geometry = createGeometries();
  const standard = (roughness, metalness, extra) =>
    new THREE.MeshStandardMaterial({ roughness, metalness, ...extra });
  const rough = () => standard(0.92, 0, { vertexColors: true, flatShading: true });

  const meshes = {};
  const define = (key, shape, material, capacity, { shadow = false, large = false } = {}) => {
    const mesh = new THREE.InstancedMesh(geometry[shape], material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, new THREE.Color());
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    if (large) mesh.layers.enable(REFLECTION_LAYER);
    meshes[key] = mesh;
    scene.add(mesh);
  };

  define('concrete', 'box', standard(0.9, 0), 300, { shadow: true, large: true });
  define('paint', 'box', standard(0.32, 0.35), 200, { shadow: true, large: true });
  define('matte', 'box', standard(0.75, 0.05), 900);
  define('glass', 'box', standard(0.08, 0.85), 600);
  define('glow', 'box', new THREE.MeshBasicMaterial(), 400, { large: true });
  define('carBody', 'carBody', standard(0.28, 0.45), 80, { shadow: true, large: true });
  define('carGlass', 'carGlass', standard(0.06, 0.9), 80, { large: true });
  define('wheel', 'wheel', standard(0.7, 0.2, { vertexColors: true }), 360);
  define('pipe', 'pipe', standard(0.38, 0.75), 600);
  define('cone', 'cone', standard(0.6, 0, { vertexColors: true }), 160);
  define('jersey', 'jersey', standard(0.88, 0, { vertexColors: true }), 90, { shadow: true, large: true });
  define('rock', 'rock', rough(), 700, { shadow: true, large: true });
  define('slab', 'slab', rough(), 160, { shadow: true, large: true });
  define('frond', 'frond', standard(0.8, 0, { side: THREE.DoubleSide }), 200);
  define('trunk', 'trunk', standard(0.95, 0, { vertexColors: true }), 80, { shadow: true, large: true });

  const list = Object.values(meshes);

  return {
    /** Bounding box of one unscaled part. */
    bounds(key) {
      const { geometry: shape } = meshes[key];
      if (!shape.boundingBox) shape.computeBoundingBox();
      return shape.boundingBox;
    },

    begin() {
      for (const mesh of list) mesh.count = 0;
    },

    add(key, matrix, color) {
      const mesh = meshes[key];
      if (mesh.count >= mesh.instanceMatrix.count) return;
      mesh.setMatrixAt(mesh.count, matrix);
      mesh.setColorAt(mesh.count, color);
      mesh.count += 1;
    },

    end() {
      for (const mesh of list) {
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    },
  };
}
