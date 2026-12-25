import * as THREE from 'three';
import { SURFACES as PHOTOGRAPHED } from '../assets/manifest.js';
import { layerOf } from './photos.js';

const { concrete, metal, rust, planks } = PHOTOGRAPHED;

/**
 * Everything obstacles are made of: a photo brought to an average colour. `shine` scales the roughness of the photo,
 * `glow` is light, negative when it blinks, and `tinted` surfaces take the paint of the obstacle.
 */
export const SURFACES = {
  concrete: { photo: concrete, color: 0x8f897e, tinted: true },
  fracture: { photo: concrete, color: 0x948b7e, shine: 1.1, tinted: true },
  bodywork: { photo: metal, color: 0xffffff, shine: 0.45, tinted: true },
  sheetMetal: { photo: metal, color: 0x7f858a, shine: 0.9, metalness: 0.55 },
  steel: { photo: metal, color: 0xa4a9ad, shine: 0.7, metalness: 0.85 },
  rust: { photo: rust, color: 0x8a5232 },
  underbody: { photo: rust, color: 0x3b2f28 },
  charred: { photo: rust, color: 0x6e4a37, shine: 2.2 },
  orange: { photo: metal, color: 0xcf430c, shine: 0.75 },
  white: { photo: metal, color: 0xb9b6ac, shine: 0.75 },
  yellow: { photo: metal, color: 0xcf9012, shine: 0.75 },
  blackPaint: { photo: metal, color: 0x17181a, shine: 0.9 },
  wood: { photo: planks, color: 0x957350, grain: true },
  agedWood: { photo: planks, color: 0x6b5b4b, grain: true },
  bark: { photo: planks, color: 0x7a6552, grain: true },
  leaf: { photo: planks, color: 0x4d6128 },
  dryLeaf: { photo: planks, color: 0x9a834a },
  burlap: { photo: concrete, color: 0x75674c, shine: 1.2 },
  rubber: { photo: metal, color: 0x1b1b1d, shine: 1.6 },
  cavity: { photo: metal, color: 0x060607, shine: 3 },
  glass: { photo: metal, color: 0x5c6a71, shine: 0.1, metalness: 0.95 },
  crackedGlass: { photo: metal, color: 0xa3b7b8, shine: 0.35, metalness: 0.1 },
  reflector: { photo: metal, color: 0xff7a1a, shine: 0.4, glow: 0.35 },
  roadPaint: { photo: concrete, color: 0xf0e2ae, glow: 0.35 },
  headlight: { photo: metal, color: 0xfff3dc, shine: 0.3, glow: 5 },
  taillight: { photo: metal, color: 0xff1c10, shine: 0.4, glow: 2.4 },
  lens: { photo: metal, color: 0x8f989c, shine: 0.15, metalness: 0.75 },
  tailLens: { photo: metal, color: 0x5e100c, shine: 0.2 },
  beacon: { photo: metal, color: 0xffa31a, shine: 0.4, glow: -7 },
};

const shade = new THREE.Color();

/** The vertex attributes of one surface: colour over the photo, and how its layer is to be shown. */
export function lookOf(name) {
  const { photo, color, shine = 1, metalness = 0, glow = 0, tinted = false, grain = false } = SURFACES[name];
  const over = shade.setHex(color).toArray().map((value, i) => value / photo.mean[i]);
  return { layer: layerOf(photo), metres: photo.metres, over, skin: [shine, metalness, tinted ? 1 : 0, glow], grain };
}

const VERTEX_PARS = /* glsl */ `#include <common>
  attribute vec3 photo;
  attribute vec4 skin;
  varying vec3 vPhoto;
  varying vec4 vSkin;
  varying vec3 vPlace;
  varying float vPart;
  varying float vUpward;
  varying float vAltitude;`;

const VERTEX = /* glsl */ `#include <project_vertex>
  vPhoto = photo;
  vSkin = skin;
  vPlace = position * length(batchingMatrix[0].xyz);
  vPart = fract(float(getIndirectIndex(gl_DrawID)) * 0.3819);
  vUpward = normalize(mat3(batchingMatrix) * normal).y;
  vAltitude = (modelMatrix * batchingMatrix * vec4(position, 1.0)).y;
  vColor.rgb = mix(color, vColor.rgb, skin.z);`;

const FRAGMENT_PARS = /* glsl */ `#include <common>
  uniform sampler2DArray uPhotoColour;
  uniform sampler2DArray uPhotoNormal;
  uniform sampler2DArray uPhotoSurface;
  uniform sampler2D uNoise;
  uniform float uWetness;
  uniform float uTime;
  varying vec3 vPhoto;
  varying vec4 vSkin;
  varying vec3 vPlace;
  varying float vPart;
  varying float vUpward;
  varying float vAltitude;
  float wornRoughness;
  float wornMetalness;
  float shelter;

  /** Turns a slope of the photo into view space without tangents, from how the photo runs across the screen. */
  vec3 tiltByPhoto(vec3 surface, vec3 eye, vec3 slope) {
    vec3 across = cross(dFdy(eye), surface);
    vec3 along = cross(surface, dFdx(eye));
    vec2 photoX = dFdx(vPhoto.xy);
    vec2 photoY = dFdy(vPhoto.xy);
    vec3 tangent = across * photoX.x + along * photoY.x;
    vec3 bitangent = across * photoX.y + along * photoY.y;
    float reach = max(dot(tangent, tangent), dot(bitangent, bitangent));
    return normalize((tangent * slope.x + bitangent * slope.y) * inversesqrt(max(reach, 1e-20)) + surface * slope.z);
  }`;

const WEATHER = /* glsl */ `#include <color_fragment>
{
  vec3 skin = diffuseColor.rgb * texture(uPhotoColour, vPhoto).rgb;
  vec3 surface = texture(uPhotoSurface, vPhoto).rgb;
  float patches = texture2D(uNoise, vPlace.xz / 2.7 + vPlace.y * vec2(0.31, 0.17) + vPart).r;
  float settled = smoothstep(0.35, 0.95, vUpward) * smoothstep(0.3, 0.7, patches) * (1.0 - uWetness);
  float grime = 1.0 - smoothstep(-0.05, 0.55, vAltitude + (patches - 0.5) * 0.3);
  float porous = smoothstep(0.35, 0.8, surface.g);
  skin = mix(skin, vec3(0.27, 0.235, 0.19), settled * 0.4);
  skin *= mix(1.0, 0.6, uWetness * porous) * mix(1.0, 0.6, grime);
  shelter = surface.r;
  wornMetalness = max(surface.b, vSkin.y) * (1.0 - settled * 0.7);
  wornRoughness = clamp(surface.g * vSkin.x, 0.04, 1.0);
  wornRoughness = mix(wornRoughness, 0.95, settled * 0.6);
  float reached = uWetness * step(vSkin.x, 2.0);
  wornRoughness = mix(wornRoughness, 0.24, reached * (0.3 + 0.45 * smoothstep(0.2, 0.9, vUpward)));
  diffuseColor.rgb = skin;
}`;

const TILT = /* glsl */ `
  normal = tiltByPhoto(normal, -vViewPosition, texture(uPhotoNormal, vPhoto).xyz * 2.0 - 1.0);`;

const GLOW = /* glsl */ `
  totalEmissiveRadiance += diffuseColor.rgb * (vSkin.w < 0.0 ? -vSkin.w * step(fract(uTime * 1.3 + vPart), 0.5) : vSkin.w);`;

const SHELTER = /* glsl */ `
  reflectedLight.indirectDiffuse *= shelter;
  reflectedLight.indirectSpecular *= shelter;`;

/** In the dark whatever stands on the road throws the headlights back from far away. */
const HEADLIGHTS = /* glsl */ `#include <lights_fragment_end>
#if NUM_SPOT_LIGHTS > 0
{
  IncidentLight lamps;
  getSpotLightInfo(spotLights[0], geometryPosition, lamps);
  reflectedLight.directDiffuse += lamps.color * BRDF_Lambert(material.diffuseColor + 0.04) * 2.6 * smoothstep(25.0, 160.0, length(vViewPosition));
}
#endif`;

/** The one material of everything on the road: `photos` are its texture arrays, `uniforms` are uNoise, uWetness and uTime. */
export function createHazardMaterial(photos, uniforms) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const { map, normalMap, ormMap } = photos;
  const pictures = { uPhotoColour: { value: map }, uPhotoNormal: { value: normalMap }, uPhotoSurface: { value: ormMap } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, pictures, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_PARS)
      .replace('#include <project_vertex>', VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAGMENT_PARS)
      .replace('#include <color_fragment>', WEATHER)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = wornRoughness;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = wornMetalness;')
      .replace('#include <normal_fragment_maps>', TILT)
      .replace('#include <emissivemap_fragment>', GLOW)
      .replace('#include <aomap_fragment>', SHELTER)
      .replace('#include <lights_fragment_end>', HEADLIGHTS);
  };
  material.customProgramCacheKey = () => 'hazard';
  return material;
}
