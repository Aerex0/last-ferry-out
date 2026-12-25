import * as THREE from 'three';
import { detailFor } from './detailLevel.js';
import { shadowHeight } from './heightFog.js';
import { TUBE_LIGHT } from './tunnelSection.js';

const SHADOW_HALF = 58;
const SHADOW_AHEAD = 36;
const SUN_DISTANCE = 220;
/** Added to every height where no fronts shade the street: far above any roof. */
const OPEN_SKY = 1000;
/** The fronts that shade a street beyond the shadow map: how far from its middle, and the height of their roofs on each side. */
const FRONTS = { ahead: 130, from: 16, left: 42, right: 17 };
/** Metres around the edge of that shade over which the light fades in, see streetShade. */
const SOFT_EDGE = 12;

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
  const axis = new THREE.Vector3();
  const toRight = new THREE.Vector3();
  const slant = new THREE.Vector3();
  const tubeLight = new THREE.Color(...TUBE_LIGHT);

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

  /** How far a point lies above the shade of the fronts follows from its place in the shadow map, because all rays are parallel. */
  const measureShade = (s, canyon) => {
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
    sun.shadow.updateMatrices(sun);
    const { elements } = inverse.copy(sun.shadow.matrix).invert();
    track.toWorld(s + FRONTS.ahead, 0, 0, axis);
    track.toWorld(s + FRONTS.ahead, 1, 0, toRight).sub(axis);
    const across = direction.dot(toRight);
    const slope = direction.y / Math.max(0.3, Math.abs(across));
    slant.copy(toRight).multiplyScalar(-Math.sign(across) * slope).setY(1);
    const roofs = across > 0 ? FRONTS.right : FRONTS.left;
    const offset = -slant.dot(axis) + axis.y + FRONTS.from * slope - roofs + SOFT_EDGE;
    const along = (column) => slant.x * elements[column] + slant.y * elements[column + 1] + slant.z * elements[column + 2];
    shadowHeight.set([along(0), along(4), along(8), along(12) + offset + (1 - canyon) * OPEN_SKY]);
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
    sun.intensity = atmosphere.sunIntensity * (1 - enclosed);
    fill.color.fromArray(atmosphere.skyTop).lerp(tubeLight, enclosed);
    fill.groundColor.fromArray(atmosphere.groundLight);
    fill.intensity = atmosphere.ambient * 2.6;
    measureShade(player.s, atmosphere.canyon);
  };

  return { update, sunDirection: direction };
}
