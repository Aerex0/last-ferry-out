import * as THREE from 'three';
import { detailFor } from './detailLevel.js';

const SHADOW_HALF = 58;
const SHADOW_AHEAD = 36;
const SUN_DISTANCE = 220;

/** Sun with a texel-snapped shadow box around the road ahead, plus sky/ground fill. */
export function createLighting({ scene, track, quality }) {
  const sun = new THREE.DirectionalLight();
  const fill = new THREE.HemisphereLight();
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -SHADOW_HALF,
    right: SHADOW_HALF,
    top: SHADOW_HALF,
    bottom: -SHADOW_HALF,
    near: 1,
    far: SUN_DISTANCE * 2,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.layers.enable(1);
  fill.layers.enable(1);
  scene.add(sun, sun.target, fill);

  const direction = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const inverse = new THREE.Matrix4();
  const origin = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  const resizeShadow = () => {
    const { shadowScale, softShadows } = detailFor(quality.settings);
    const size = Math.max(256, quality.settings.shadowMapSize * shadowScale);
    if (sun.shadow.mapSize.x === size) return;
    sun.shadow.radius = softShadows ? 2 : 1;
    sun.shadow.bias = -0.4 / size;
    sun.shadow.normalBias = 600 / size;
    sun.shadow.mapSize.set(size, size);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  };

  const snapToTexels = () => {
    const texel = (SHADOW_HALF * 2) / sun.shadow.mapSize.x;
    basis.lookAt(direction, origin, up);
    inverse.copy(basis).invert();
    centre.applyMatrix4(inverse);
    centre.x = Math.round(centre.x / texel) * texel;
    centre.y = Math.round(centre.y / texel) * texel;
    centre.applyMatrix4(basis);
  };

  const update = (player, atmosphere) => {
    const { sunAzimuth: azimuth, sunElevation: elevation, enclosed } = atmosphere;
    direction.set(
      Math.sin(azimuth) * Math.cos(elevation),
      Math.sin(elevation),
      -Math.cos(azimuth) * Math.cos(elevation),
    );
    resizeShadow();
    track.toWorld(player.s + SHADOW_AHEAD, 0, 0, centre);
    snapToTexels();
    sun.target.position.copy(centre);
    sun.position.copy(centre).addScaledVector(direction, SUN_DISTANCE);
    sun.color.fromArray(atmosphere.sunColor);
    sun.intensity = atmosphere.sunIntensity * (1 - enclosed * 0.95);
    fill.color.fromArray(atmosphere.skyHorizon);
    fill.groundColor.fromArray(atmosphere.fogColor).multiplyScalar(0.35);
    fill.intensity = atmosphere.ambient * 2.6;
  };

  return { update, sunDirection: direction };
}
