import * as THREE from 'three';

const MINERAL = 1;
const PAINT = 2;
const METAL = 3;
const WOOD = 4;
const PLASTIC = 5;

/** Everything obstacles are made of. `wear` picks how a surface ages below; `glow` is light, negative when it blinks. */
export const SURFACES = {
  concrete: { color: 0x9a948a, roughness: 0.92, wear: MINERAL },
  fracture: { color: 0xb3aca0, roughness: 0.96, wear: MINERAL },
  plaster: { color: 0xa89a86, roughness: 0.9, wear: MINERAL },
  tile: { color: 0x8fa39c, roughness: 0.45, wear: MINERAL },
  brick: { color: 0x7a4334, roughness: 0.93, wear: MINERAL },
  bodywork: { color: 0xffffff, roughness: 0.34, metalness: 0.25, wear: PAINT },
  orange: { color: 0xe4571c, roughness: 0.55, wear: PLASTIC },
  white: { color: 0xd8d6cf, roughness: 0.55, wear: PLASTIC },
  yellow: { color: 0xe0a21a, roughness: 0.55, wear: PLASTIC },
  blackPaint: { color: 0x101112, roughness: 0.6, wear: PLASTIC },
  steel: { color: 0x8c9196, roughness: 0.5, metalness: 0.8, wear: METAL },
  rust: { color: 0x6a3a22, roughness: 0.88, metalness: 0.25, wear: METAL },
  underbody: { color: 0x2a2826, roughness: 0.9, metalness: 0.2, wear: METAL },
  wood: { color: 0xa17a4c, roughness: 0.85, wear: WOOD },
  agedWood: { color: 0x6d5a45, roughness: 0.9, wear: WOOD },
  bark: { color: 0x6f5a45, roughness: 0.95, wear: WOOD },
  leaf: { color: 0x4d6128, roughness: 0.75, wear: WOOD },
  dryLeaf: { color: 0x87713d, roughness: 0.85, wear: WOOD },
  rubber: { color: 0x17171a, roughness: 0.9 },
  cavity: { color: 0x08080a, roughness: 1 },
  glass: { color: 0x10171b, roughness: 0.08, metalness: 0.5 },
  crackedGlass: { color: 0x9fb4b6, roughness: 0.35, metalness: 0.1 },
  reflector: { color: 0xff7a1a, roughness: 0.25, glow: 0.35 },
  roadPaint: { color: 0xe9d9a0, roughness: 0.6, glow: 0.55 },
  headlight: { color: 0xfff3dc, roughness: 0.2, glow: 5 },
  taillight: { color: 0xff1c10, roughness: 0.3, glow: 2.4 },
  beacon: { color: 0xffa31a, roughness: 0.3, glow: -7 },
};

/**
 * Weathering in real metres, projected from the side a face points to. To use photographs, replace the colour, slope
 * and roughness set here with fetches at `at / size`, one block per kind of wear.
 */
const WEATHER = /* glsl */ `
{
  vec3 facing = abs(vFacing);
  vec2 at = facing.y > max(facing.x, facing.z) ? vPlace.xz : facing.x > facing.z ? vPlace.zy : vPlace.xy;
  vec3 broad = texture2D(uNoise, at / 3.1 + vPart).rgb;
  vec3 close = texture2D(uNoise, at / 0.62 + vPart).rgb;
  vec2 slope = (close.gb - 0.5) * 0.9 + (broad.gb - 0.5) * 0.5;
  vec3 skin = diffuseColor.rgb;
  float rough = vSkin.x;
  float metal = vSkin.y;
  float porous = 0.0;
  int wear = int(vSkin.z + 0.5);

  if (wear == ${MINERAL}) {
    float streak = texture2D(uNoise, vec2(at.x / 0.45, at.y / 5.0) + vPart).r;
    skin *= (0.35 + broad.r * 0.75 + close.r * 0.4) * mix(0.78, 1.05, smoothstep(0.3, 0.55, streak));
    float pits = texture2D(uNoise, at / 0.23 + vPart).r;
    skin *= mix(0.62, 1.0, smoothstep(0.26, 0.42, pits + (broad.r - 0.5) * 0.3));
    slope *= 1.7;
    porous = 1.0;
  } else if (wear == ${PAINT}) {
    float chipped = smoothstep(0.68, 0.71, broad.r * 0.75 + close.r * 0.4);
    skin = mix(skin * (0.7 + 0.45 * broad.r), vec3(0.075, 0.07, 0.066) * (0.6 + close.r), chipped);
    rough = mix(rough + 0.35 * smoothstep(0.45, 0.7, broad.r), 0.92, chipped);
    metal *= 1.0 - chipped;
    slope *= 0.12 + 0.8 * chipped;
  } else if (wear == ${PLASTIC}) {
    float scuffed = smoothstep(0.45, 0.75, broad.r * 0.6 + close.r * 0.5);
    skin = mix(skin * (0.82 + 0.3 * broad.r), vec3(0.12, 0.1, 0.085), scuffed * 0.55);
    rough = mix(rough, 0.9, scuffed);
    slope *= 0.15;
  } else if (wear == ${METAL}) {
    float rusted = smoothstep(0.42, 0.62, broad.r * 0.7 + close.r * 0.35);
    skin = mix(skin * (0.7 + 0.5 * close.r), vec3(0.13, 0.06, 0.032) * (0.5 + close.r), rusted * 0.75);
    rough = mix(rough, 0.92, rusted);
    metal *= 1.0 - rusted;
    slope *= 0.6;
  } else if (wear == 0) {
    slope = vec2(0.0);
  } else if (wear == ${WOOD}) {
    float grain = texture2D(uNoise, vec2(at.x / 2.4, at.y / 0.12) + vPart).r;
    skin *= 0.45 + grain * 0.75 + broad.r * 0.3;
    slope *= 0.8;
    porous = 0.8;
  }

  float settled = smoothstep(0.35, 0.95, vUpward) * (0.35 + broad.r * 0.7) * (1.0 - uWetness);
  skin = mix(skin, vec3(0.3, 0.26, 0.21), settled * 0.45);
  rough = mix(rough, 0.95, settled * 0.6);
  skin *= mix(1.0, 0.55, uWetness * porous) * mix(0.42, 1.0, smoothstep(-0.05, 0.45, vAltitude));
  rough = mix(rough, 0.28, uWetness * (0.35 + 0.45 * smoothstep(0.2, 0.9, vUpward)));

  diffuseColor.rgb = skin;
  wornRoughness = rough;
  wornMetalness = metal;
  wornTilt = -(facing.y > max(facing.x, facing.z) ? vec3(slope.x, 0.0, slope.y) : facing.x > facing.z ? vec3(0.0, slope.y, slope.x) : vec3(slope, 0.0));
  wornGlow = vSkin.w < 0.0 ? -vSkin.w * step(fract(uTime * 1.3 + vPart), 0.5) : vSkin.w;
}`;

const VERTEX_PARS = /* glsl */ `#include <common>
  attribute vec4 skin;
  varying vec4 vSkin;
  varying vec3 vPlace;
  varying vec3 vFacing;
  varying float vPart;
  varying float vUpward;
  varying float vAltitude;
  varying mat3 vToView;`;

const VERTEX = /* glsl */ `#include <project_vertex>
  vSkin = skin;
  vPlace = position * length(batchingMatrix[0].xyz);
  vFacing = normal;
  vPart = fract(float(getIndirectIndex(gl_DrawID)) * 0.3819);
  vUpward = normalize(mat3(batchingMatrix) * normal).y;
  vAltitude = (modelMatrix * batchingMatrix * vec4(position, 1.0)).y;
  vToView = mat3(viewMatrix) * mat3(batchingMatrix);
  if (skin.w != 0.0 || skin.z < 0.5) vColor.rgb = color;`;

const FRAGMENT_PARS = /* glsl */ `#include <common>
  uniform sampler2D uNoise;
  uniform float uWetness;
  uniform float uTime;
  varying vec4 vSkin;
  varying vec3 vPlace;
  varying vec3 vFacing;
  varying float vPart;
  varying float vUpward;
  varying float vAltitude;
  varying mat3 vToView;
  float wornRoughness;
  float wornMetalness;
  float wornGlow;
  vec3 wornTilt;`;

/** The one material of everything on the road; `uniforms` are uNoise, uWetness and uTime. */
export function createHazardMaterial(uniforms) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_PARS)
      .replace('#include <project_vertex>', VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_PARS)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${WEATHER}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = wornRoughness;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = wornMetalness;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + vToView * wornTilt);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * wornGlow;');
  };
  material.customProgramCacheKey = () => 'hazard';
  return material;
}
