import * as THREE from 'three';
import { detailFor } from './detailLevel.js';

const MIN_WETNESS = 0.05;

/**
 * Planar reflection of layer 1 about y = 0, rendered just before the road draws so it
 * always matches the camera of the current frame.
 */
export function createReflection({ renderer, scene, camera, quality }, road, uniforms) {
  const target = new THREE.WebGLRenderTarget(16, 16, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const mirror = new THREE.PerspectiveCamera();
  mirror.layers.set(1);
  const direction = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const toTexture = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  let pending = false;

  uniforms.uReflection.value = target.texture;

  const aimMirror = () => {
    camera.updateMatrixWorld();
    mirror.position.setFromMatrixPosition(camera.matrixWorld);
    camera.getWorldDirection(direction);
    mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    mirror.up.y *= -1;
    mirror.position.y *= -1;
    direction.y *= -1;
    mirror.lookAt(aim.copy(mirror.position).add(direction));
    mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    uniforms.uReflectionMatrix.value
      .copy(toTexture)
      .multiply(mirror.projectionMatrix)
      .multiply(mirror.matrixWorldInverse);
  };

  const render = () => {
    const previousTarget = renderer.getRenderTarget();
    const autoUpdate = renderer.shadowMap.autoUpdate;
    const background = scene.background;
    renderer.shadowMap.autoUpdate = false;
    scene.background = null;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, mirror);
    renderer.setRenderTarget(previousTarget);
    renderer.shadowMap.autoUpdate = autoUpdate;
    scene.background = background;
  };

  road.onBeforeRender = (_renderer, _scene, viewer) => {
    if (!pending || viewer !== camera) return;
    pending = false;
    aimMirror();
    render();
  };

  const update = (wetness) => {
    const size = quality.settings.reflectionSize * detailFor(quality.settings).reflectionScale;
    const active = size > 0 && wetness > MIN_WETNESS;
    uniforms.uHasReflection.value = active ? 1 : 0;
    pending = active;
    if (active && target.width !== size) target.setSize(size, Math.round((size * 9) / 16));
  };

  return { update, target };
}
