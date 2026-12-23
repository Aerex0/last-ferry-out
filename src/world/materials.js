import * as THREE from 'three';
import { projectFallen } from './buildings/fallShader.js';
import { useCheapReflections } from './cheapReflections.js';
import { patchMaterial } from './patchMaterial.js';
import { SURFACE_PARS } from './surfaces.js';

// A negative power marks a faulty tube that stutters; zero is dead.
const POWER = `(aPower < 0.0 ? step(0.1, sin(uTime * 21.0 + aPower * 40.0) + sin(uTime * 6.7 + aPower * 90.0)) : aPower)`;

/** Dirt, rust and contact darkening on top of a named surface, projected in metres from the dominant side. */
const wear = (surface, rust) => `
{
  vec3 facing = abs(vPropNormal);
  vec2 at = facing.y > max(facing.x, facing.z) ? vPropPosition.xz : facing.x > facing.z ? vPropPosition.zy : vPropPosition.xy;
  vec4 broad = texture2D(uNoise, at / 7.0 + vPropPosition.w);
  vec4 fine = texture2D(uNoise, at / 1.1 + vPropPosition.w);
  Surface skin = ${surface}Surface(at, broad.r);
  float grime = smoothstep(0.3, 0.8, broad.r * 0.65 + fine.g * 0.4);
  diffuseColor.rgb *= skin.colour * mix(1.12, 0.55, grime);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.052, 0.03), smoothstep(0.62, 0.74, broad.g * 0.65 + fine.r * 0.4) * ${rust.toFixed(2)});
  diffuseColor.rgb *= mix(0.36, 1.0, smoothstep(-0.05, 0.8, vPropHeight));
  propRough = mix(skin.rough, 0.95, grime);
  propTilt = (fine.rga - vec3(0.5, 0.5, 0.75)) * (0.12 + grime * 0.45) + vec3(skin.slope, 0.0);
}`;

const propShader = (surface, rust) => (shader) => {
  useCheapReflections(shader, 0.6);
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      attribute float aGlow;
      attribute float aPower;
      uniform float uTime;
      varying float vGlow;
      varying float vPropHeight;
      varying vec3 vPropNormal;
      varying vec4 vPropPosition;`,
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vGlow = aGlow * ${POWER};
      vPropNormal = normal;
      vPropPosition = vec4(position * length(instanceMatrix[0].xyz), fract(instanceMatrix[3].x * 0.137));
      vPropHeight = (instanceMatrix * vec4(position, 1.0)).y;`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      varying float vGlow;
      varying float vPropHeight;
      varying vec3 vPropNormal;
      varying vec4 vPropPosition;
      float propRough;
      vec3 propTilt;
      ${SURFACE_PARS}`,
    )
    .replace('#include <color_fragment>', `#include <color_fragment>\n${wear(surface, rust)}`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = propRough;')
    .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + propTilt);')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor * vGlow * 5.0;');
};

/** Vertex-coloured props, one material per surface. `prop` is painted metal and the default. */
export function createPropMaterials(uniforms) {
  const create = (surface, rust) =>
    patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1 }), `prop-${surface}`, uniforms, propShader(surface, rust));
  return { prop: create('metal', 0.6), container: create('container', 0.6), rubble: create('rubble', 0.15), sand: create('sand', 0) };
}

/** Soft dark blot laid on the ground under anything heavy. */
export const createContactMaterial = () =>
  new THREE.ShaderMaterial({
    vertexShader: `
      varying vec2 vAt;
      void main() {
        vAt = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vAt;
      void main() {
        float shade = smoothstep(1.0, 0.25, length(vAt)) * 0.72;
        gl_FragColor = vec4(vec3(0.0), shade);
      }`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

const flutter = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float aGlow;\nuniform float uTime;')
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float gust = instanceMatrix[3].x + instanceMatrix[3].z * 0.7;
      float ripple = sin(uTime * 9.0 + position.x * 3.1 + gust) + 0.5 * sin(uTime * 15.7 + position.x * 5.3 + position.y * 2.0);
      transformed.z += ripple * aGlow * 0.16;
      transformed.y += ripple * aGlow * 0.05;`,
    );
};

/** Tape, awnings and flags: aGlow doubles as looseness, so tied edges (0) stay put. */
export function createClothMaterials(uniforms) {
  const create = () => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const flutterOnFacade = (shader) => {
    flutter(shader);
    projectFallen(shader);
  };
  return {
    cloth: patchMaterial(create(), 'cloth', uniforms, flutter),
    awning: patchMaterial(create(), 'awning', uniforms, flutterOnFacade),
  };
}

export function createPalmMaterial(uniforms) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const sway = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float phase = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.07;
        float bend = pow(clamp(position.y / 9.0, 0.0, 1.2), 2.0);
        float reach = length(position.xz);
        transformed.x += bend * (0.45 + 0.3 * sin(uTime * 1.7 + phase));
        transformed.y += reach * 0.09 * sin(uTime * 5.0 + phase + reach * 1.6);`,
      );
  };
  return patchMaterial(material, 'palm', uniforms, sway);
}

/** Additive neon lettering; aInfo.x picks the atlas row and aInfo.z leans it with its building. */
export function createSignMaterial(uniforms, atlas, rows) {
  const material = new THREE.MeshBasicMaterial({
    map: atlas,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const atlasRow = (shader) => {
    projectFallen(shader);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      vMapUv = vec2(uv.x, (uv.y + ${rows - 1}.0 - aInfo.x) / ${rows}.0);`,
    );
  };
  return patchMaterial(material, 'sign', uniforms, atlasRow);
}
