import * as THREE from 'three';
import { MODELS } from '../../assets/manifest.js';
import { projectFallen } from '../buildings/fallShader.js';
import { useCheapReflections } from '../cheapReflections.js';
import { patchMaterial } from '../patchMaterial.js';
import { useTubeLight } from '../tubeLight.js';
import { WEATHERING_PARS } from '../weathering.js';
import { zoneOf } from './photoLayers.js';

const LEVELS = 3;

const flatTexture = (...rgba) => {
  const texture = new THREE.DataTexture(new Uint8Array(rgba), 1, 1);
  texture.needsUpdate = true;
  return texture;
};
const BLANK = { map: flatTexture(128, 128, 128, 255), normalMap: flatTexture(128, 128, 255, 255), ormMap: flatTexture(255, 220, 0, 255) };

/** Bends in the wind, more towards the top and the tips. */
const SWAY = `
float phase = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.07;
float bend = pow(clamp(position.y / 9.0, 0.0, 1.3), 2.0);
float reach = length(position.xz) * smoothstep(4.0, 7.0, position.y);
transformed.x += bend * (0.3 + 0.22 * sin(uTime * 1.7 + phase));
transformed.y += reach * 0.07 * sin(uTime * 5.0 + phase + reach * 1.6);`;

/** Green leaves glow when the sun is behind them. */
const TRANSLUCENT = `
#if NUM_DIR_LIGHTS > 0
  float leafy = smoothstep(0.0, 0.03, material.diffuseColor.g - material.diffuseColor.r);
  reflectedLight.directDiffuse += leafy * directionalLights[0].color * material.diffuseColor * vec3(0.34, 0.3, 0.1) * saturate(-dot(normal, directionalLights[0].direction));
#endif`;

/** Street dirt over a scan: dark near the ground and in creases, wet or dusty on top like everything else in its zone. */
const weather = ({ painted, cutout }) => `
{
  vec4 pack = texture2D(uPack, vMapUv);
  roughnessFactor = ${cutout ? 'max(0.85, pack.g)' : 'pack.g'};
  metalnessFactor = pack.b;
  if (uSharp > 0.5) {
    #include <normal_fragment_maps>
  }
  ${painted ? 'diffuseColor.rgb = mix(sampledDiffuseColor.rgb, diffuseColor.rgb, smoothstep(0.0, 0.6, pack.a));' : ''}
  float upward = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  diffuseColor.rgb *= mix(0.35, 1.0, pack.r) * mix(0.5, 1.0, smoothstep(0.0, 0.8, vAbove));
  weather(diffuseColor.rgb, roughnessFactor, upward + pack.r * 0.25 - 0.2, ${cutout ? '0.2' : '0.7'});
}`;

const scannedShader = (model, motion, pack) => (shader) => {
  shader.uniforms.uPack = pack;
  if (motion === 'falls') projectFallen(shader);
  if (motion === 'sways') shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWAY}`);
  if (model.cutout) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${TRANSLUCENT}`);
  useCheapReflections(shader, 0.55);
  useTubeLight(shader, 'vAbove');
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying float vAbove;\nuniform float uTime;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAbove = (instanceMatrix * vec4(position, 1.0)).y;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying float vAbove;\nuniform sampler2D uPack;\nuniform float uSharp;\n${WEATHERING_PARS}`)
    .replace('#include <normal_fragment_maps>', weather(model).replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps));
};

function createKit(name, motion, uniforms) {
  const { cutout, doubleSided, painted } = MODELS[name];
  const material = new THREE.MeshStandardMaterial({
    map: BLANK.map, normalMap: BLANK.normalMap, alphaTest: cutout ? 0.5 : 0, side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  });
  const pack = { value: BLANK.ormMap };
  patchMaterial(material, `scanned ${motion} ${painted ? 'painted' : ''} ${cutout ? 'cutout' : ''}`, uniforms, scannedShader(MODELS[name], motion, pack));
  const dress = ({ map, normalMap, ormMap }) => {
    Object.assign(material, { map, normalMap });
    pack.value = ormMap;
  };
  return { material, dress };
}

const matrix = new THREE.Matrix4();
const normalMatrix = new THREE.Matrix3();
const euler = new THREE.Euler(0, 0, 0, 'YXZ');
const vector = new THREE.Vector3();

/** Shared: use the result before the next call. */
export const matrixOf = ({ x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0, size = 1 }) =>
  matrix.makeRotationFromEuler(euler.set(pitch, yaw, roll)).scale(vector.setScalar(size)).setPosition(x, y, z);

/** One geometry out of several, each moved to its place. */
function mergePlaced(pieces) {
  const count = pieces.reduce((sum, { geometry }) => sum + geometry.attributes.position.count, 0);
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const index = [];
  let first = 0;
  for (const { geometry, place } of pieces) {
    const from = geometry.attributes;
    matrixOf(place);
    normalMatrix.getNormalMatrix(matrix);
    for (let i = 0; i < from.position.count; i++) {
      vector.fromBufferAttribute(from.position, i).applyMatrix4(matrix).toArray(position, (first + i) * 3);
      vector.fromBufferAttribute(from.normal, i).applyMatrix3(normalMatrix).normalize().toArray(normal, (first + i) * 3);
      uv[(first + i) * 2] = from.uv.getX(i);
      uv[(first + i) * 2 + 1] = from.uv.getY(i);
    }
    for (const corner of geometry.index.array) index.push(first + corner);
    first += from.position.count;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  merged.setIndex(index);
  return merged;
}

/**
 * Scanned props. `parts` lists [model, place, coarser] from one texture kit; `coarser` skips that many levels of detail.
 * A prop of a later zone stays empty until its models have been fetched.
 */
export function createScannedModels({ assets, arrivals, uniforms }) {
  const kits = new Map();

  /** `motion`: 'sways' in the wind, 'falls' with the building it hangs on, or 'stands'. */
  const materialFor = (name, motion = 'stands') => {
    const key = `${MODELS[name].map.url} ${motion}`;
    if (!kits.has(key)) {
      const kit = createKit(name, motion, uniforms);
      kits.set(key, kit);
      arrivals.when(zoneOf('models', name), () => kit.dress(assets.model(name)));
    }
    return kits.get(key).material;
  };

  const levelOf = (parts, level) =>
    mergePlaced(parts.map(([name, place = {}, coarser = 0]) => ({ geometry: assets.model(name).lods[Math.min(LEVELS - 1, level + coarser)].geometry, place })));

  /** Calls `use` with the geometry of every level of detail, from fine to coarse, once the models are there. */
  const whenReady = (parts, use) => {
    arrivals.when(zoneOf('models', parts[0][0]), () => use(Array.from({ length: LEVELS }, (_, level) => levelOf(parts, level))));
  };

  return { materialFor, whenReady };
}
