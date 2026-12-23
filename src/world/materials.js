import * as THREE from 'three';

const FALL_PARS = `
attribute vec4 aFall;
attribute vec4 aInfo;
uniform float uWaveS;
uniform float uPlayerS;

// aFall: pivot x, pivot z, road yaw, signed distance along the route (sign is the road side).
vec3 fallen(vec3 world) {
  float side = sign(aFall.w);
  float at = abs(aFall.w);
  float progress = clamp((uWaveS - at + 90.0) / 130.0, 0.0, 1.0);
  float ahead = aInfo.z * smoothstep(at - 210.0, at - 90.0, uPlayerS);
  float angle = ahead * 0.3 + progress * progress * 0.8;
  vec3 right = vec3(cos(aFall.z), 0.0, -sin(aFall.z));
  vec3 forward = vec3(-sin(aFall.z), 0.0, -cos(aFall.z));
  vec3 offset = world - vec3(aFall.x, 0.0, aFall.y);
  float across = dot(offset, right);
  float along = dot(offset, forward);
  float turned = across * cos(angle) - side * offset.y * sin(angle);
  float height = offset.y * cos(angle) + side * across * sin(angle);
  height -= progress * progress * progress * 45.0;
  return vec3(aFall.x, height, aFall.y) + right * turned + forward * along;
}`;

const projectFallen = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${FALL_PARS}`)
    .replace(
      '#include <project_vertex>',
      `vec4 fallenPosition = vec4(fallen((instanceMatrix * vec4(transformed, 1.0)).xyz), 1.0);
      vec4 mvPosition = viewMatrix * fallenPosition;
      gl_Position = projectionMatrix * mvPosition;`,
    )
    .replace(
      '#include <worldpos_vertex>',
      `#if defined(USE_SHADOWMAP) || defined(USE_ENVMAP) || NUM_SPOT_LIGHT_COORDS > 0
        vec4 worldPosition = fallenPosition;
      #endif`,
    );
};

const patch = (material, key, uniforms, edit) => {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    edit(shader);
  };
  material.customProgramCacheKey = () => key;
  return material;
};

const FACADE_FRAGMENT = `
{
  vec2 bays = vFacadeUv / vec2(3.2, 3.5);
  vec4 facade = texture(uFacades, vec3(bays / 4.0, vStyle));
  float wall = 1.0 - step(0.5, vRoof);
  vec2 cell = floor(bays);
  float chance = hash(cell + vSeed);
  float gutted = step(hash(vec2(cell.y, vSeed)), 0.07) * wall;
  float stain = texture2D(uNoise, vFacadeUv / 37.0 + vSeed).r;
  facadeGlass = facade.a * wall * (1.0 - gutted);
  diffuseColor.rgb *= mix(vec3(0.09), facade.rgb, wall) * (0.45 + stain * 0.9);
  diffuseColor.rgb *= (1.0 - gutted * 0.8) * mix(0.45, 1.0, smoothstep(0.0, 9.0, vFacadeUv.y));
  float far = smoothstep(0.35, 1.2, fwidth(bays.x));
  float lit = mix(step(0.86, chance), 0.07, far) * facadeGlass;
  vec3 warm = vec3(1.0, 0.55, 0.22);
  vec3 cool = vec3(0.42, 0.72, 1.0);
  facadeGlow = mix(warm, cool, step(0.93, chance)) * lit * (0.5 + 2.2 * fract(chance * 31.0));
}`;

const facadeShader = (shader) => {
  projectFallen(shader);
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      varying vec2 vFacadeUv;
      varying float vStyle;
      varying float vSeed;
      varying float vRoof;`,
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vec3 metres = position * size;
      vFacadeUv = vec2(abs(normal.x) > 0.5 ? metres.z : metres.x, metres.y);
      vStyle = aInfo.x;
      vSeed = aInfo.y;
      vRoof = abs(normal.y);`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      uniform mediump sampler2DArray uFacades;
      uniform sampler2D uNoise;
      varying vec2 vFacadeUv;
      varying float vStyle;
      varying float vSeed;
      varying float vRoof;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float facadeGlass;
      vec3 facadeGlow;`,
    )
    .replace('#include <map_fragment>', FACADE_FRAGMENT)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.85, 0.16, facadeGlass);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = facadeGlass * 0.6;')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += facadeGlow;');
};

export function createFacadeMaterials(uniforms) {
  const material = patch(new THREE.MeshStandardMaterial(), 'facade', uniforms, facadeShader);
  const depth = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'fallDepth', uniforms, projectFallen);
  return { material, depth };
}

// A negative power marks a faulty tube that stutters; zero is dead.
const POWER = `(aPower < 0.0 ? step(0.1, sin(uTime * 21.0 + aPower * 40.0) + sin(uTime * 6.7 + aPower * 90.0)) : aPower)`;

const glowShader = (falls) => (shader) => {
  if (falls) projectFallen(shader);
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      attribute float aGlow;
      ${falls ? '' : 'attribute float aPower;\n      uniform float uTime;'}
      varying float vGlow;`,
    )
    .replace('#include <begin_vertex>', `#include <begin_vertex>\nvGlow = aGlow * ${falls ? '1.0' : POWER};`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vGlow;')
    .replace(
      '#include <emissivemap_fragment>',
      'totalEmissiveRadiance += diffuseColor.rgb * vGlow * 5.0;',
    );
};

export function createPropMaterials(uniforms) {
  const options = { vertexColors: true, roughness: 0.7, metalness: 0.15, flatShading: true };
  return {
    prop: patch(new THREE.MeshStandardMaterial(options), 'prop', uniforms, glowShader(false)),
    falling: patch(
      new THREE.MeshStandardMaterial({ ...options, side: THREE.DoubleSide }),
      'fallingProp',
      uniforms,
      glowShader(true),
    ),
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
  return patch(material, 'palm', uniforms, sway);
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
  return patch(material, 'sign', uniforms, atlasRow);
}
