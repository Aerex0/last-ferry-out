import * as THREE from 'three';
import { useCheapReflections } from './cheapReflections.js';
import { FAULT_SPACING, GAP_SPACING } from './roadLayout.js';
import { SURFACE_PARS } from './surfaces.js';

const PARS = `
varying vec4 vRoad;
varying vec3 vRoadWorld;
uniform sampler2D uRipple;
uniform sampler2D uReflection;
uniform mat4 uReflectionMatrix;
uniform float uHasReflection;
uniform float uWetness;
uniform float uTime;
float roadGloss;
float roadWater;
float roadSea;
vec3 roadGlow;
vec2 roadRipple;
vec2 roadBump;
${SURFACE_PARS}

float line(float value, float centre, float width) {
  float blur = fwidth(value) + 0.001;
  return 1.0 - smoothstep(width - blur, width + blur, abs(value - centre));
}

vec2 ripple(vec2 at, float scale, float speed) {
  vec2 a = texture2D(uRipple, at / scale + vec2(uTime * speed, uTime * speed * 0.6)).rg;
  vec2 b = texture2D(uRipple, at.yx / (scale * 1.7) - vec2(uTime * speed * 0.5, uTime * speed * 0.8)).gr;
  return a + b - 1.0;
}`;

// vRoad: x across the road, s along it, surface (1 coast, 0 city, -1 harbor quay, -3 tunnel), flood depth.
const SURFACE = `
{
  float x = vRoad.x;
  float s = vRoad.y;
  float coast = clamp(vRoad.z, 0.0, 1.0);
  float tunnel = step(vRoad.z, -2.0);
  float quay = clamp(-vRoad.z, 0.0, 1.0) * (1.0 - tunnel);

  float jag = texture2D(uNoise, vec2(x / 21.0, floor(s / ${FAULT_SPACING}.0) * 0.37)).r - 0.5;
  float fault = mod(s, ${FAULT_SPACING}.0) - ${FAULT_SPACING / 2}.0 - jag * 11.0;
  float torn = smoothstep(0.62, 0.3, texture2D(uNoise, vec2(floor(s / ${FAULT_SPACING}.0) * 0.23, 0.4)).g);
  x += 0.16 * torn * step(0.0, fault) * step(abs(fault), 7.0);
  float ax = abs(x);

  vec4 broad = texture2D(uNoise, vec2(x, s) / 41.0);
  vec4 fine = texture2D(uNoise, vec2(x + s * 0.13, s) / 9.0);
  vec4 grain = texture2D(uNoise, vec2(x, s * 0.97 + x * 0.21) / 2.3);
  float asphalt = 1.0 - step(7.66, ax);
  float walk = step(7.66, ax) * (1.0 - step(12.0, ax));

  vec2 at = vec2(x, s);
  float grit = grainAt(at).z;
  Surface tar = Surface(vec3(0.0), vec2(0.0), 1.0);
  Surface paving = tar;
  Surface earth = tar;
  // The ranges overlap a little so that mip levels stay right along the kerb.
  if (ax < 7.9) tar = asphaltSurface(at, broad.r);
  if (ax > 7.4) paving = pavementSurface(at, broad.r);
  if (ax > 11.7) earth = earthSurface(at, broad.r);
  vec3 colour = tar.colour;
  float patchMask = smoothstep(0.62, 0.635, texture2D(uNoise, vec2(x / 23.0, s / 61.0)).g);
  colour *= 1.0 - patchMask * 0.4;
  float wheel = 1.0 - smoothstep(0.2, 0.75, abs(abs(mod(x, 3.6) - 1.8) - 0.85));
  colour *= 1.0 - wheel * 0.16;
  float damage = smoothstep(0.4, 0.62, broad.g);
  float crack = (1.0 - fine.a) * damage;
  colour *= 1.0 - crack * 0.85;
  roadBump = vec2(0.0);
  if (damage > 0.0 && fwidth(s) < 0.2) roadBump = (vec2(texture2D(uNoise, vec2(x + s * 0.13 + 0.07, s) / 9.0).a, texture2D(uNoise, vec2(x + s * 0.13, s + 0.07) / 9.0).a) - fine.a) * damage * 0.2;

  float worn = clamp(0.35 + (grit - 1.0) * 1.3 + grain.b * 0.7 + fine.g * 0.6 - damage * 0.35, 0.0, 1.0);
  float dash = step(fract(s / 9.0), 0.5);
  float white = max(line(ax, 3.6, 0.075) * dash, line(ax, 7.2, 0.08));
  float yellow = max(line(x, 0.17, 0.06), line(x, -0.17, 0.06));
  colour = mix(colour, vec3(0.5, 0.51, 0.5), white * worn * 0.72);
  colour = mix(colour, vec3(0.5, 0.29, 0.03), yellow * worn * 0.8);

  vec3 pavement = paving.colour * (1.0 - crack * 0.7);
  vec3 lot = mix(earth.colour, paving.colour, quay);
  colour = asphalt * colour + walk * pavement + (1.0 - asphalt - walk) * lot;
  colour = mix(colour, vec3(0.3, 0.3, 0.29), line(ax, 7.72, 0.12) * worn * 0.8);
  colour = mix(colour, vec3(0.55, 0.36, 0.03), line(x, -24.6, 0.28) * step(0.3, fract((s + x) / 1.6)) * quay * worn);

  float scar = torn * step(ax, 12.0);
  float gap = scar * (1.0 - smoothstep(0.04, 0.24 + jag * 0.2, abs(fault)));
  colour = mix(colour, vec3(0.13, 0.125, 0.115) * (0.5 + grain.b), scar * smoothstep(0.75, 0.2, abs(fault + 0.35)) * step(0.45, grain.r + fine.g * 0.3) * 0.8);
  colour *= 1.0 - gap * 0.97;
  roadBump.y += scar * smoothstep(1.6, 0.0, abs(fault)) * sign(fault) * -0.3;

  roadSea = 0.0;
  float loose = 0.0;
  float damp = 0.0;
  if (coast + quay > 0.0) {
  float drift = smoothstep(0.46, 0.72, texture2D(uNoise, vec2(x / 17.0, s / 53.0)).r + smoothstep(4.0, 9.0, ax) * 0.22);
  Surface sand = sandSurface(at, broad.g);
  loose = max(drift, 1.0 - asphalt - walk) * smoothstep(0.15, 0.8, coast + (fine.g - 0.5) * 0.5 * step(0.01, coast) * step(coast, 0.99));
  colour = mix(colour, sand.colour, loose);
  roadBump *= 1.0 - loose;
  roadBump += loose * sand.slope;

  float beachEdge = mix(-95.0, -32.0, coast) + (broad.r - 0.5) * 9.0 * coast;
  float quayEdge = mix(-95.0, -26.4, quay);
  float shoreLine = coast > 0.0 ? beachEdge : quayEdge;
  roadSea = smoothstep(0.6, -0.6, x - shoreLine);
  float swash = sin(uTime * 0.8 + s * 0.09 + broad.g * 5.0);
  float surf = coast * smoothstep(1.7, 0.0, abs(x - shoreLine + 1.5 + swash * 1.4)) * smoothstep(0.35, 0.65, fine.g + grain.r * 0.25);
  damp = coast * smoothstep(5.0, 1.0, x - shoreLine) * (1.0 - roadSea);
  colour *= 1.0 - damp * 0.55;
  colour = mix(colour, mix(vec3(0.02, 0.05, 0.055), vec3(0.012, 0.022, 0.028), quay), roadSea);
  colour += surf * vec3(0.6, 0.52, 0.42);
  }

  roadBump += mix(paving.slope, tar.slope, asphalt) * (1.0 - loose);

  float wet = uWetness * (1.0 - coast);
  float hollow = broad.r * 0.62 + fine.g * 0.3 + wheel * 0.05 + gap * 0.3 + smoothstep(5.8, 7.4, ax) * asphalt * 0.12;
  float puddle = smoothstep(0.545, 0.575, hollow) * wet * (1.0 - step(12.0, ax) * 0.5);
  float dampRing = smoothstep(0.44, 0.56, hollow) * wet;
  float depth = smoothstep(0.004, 0.035, vRoad.w + (fine.r - 0.5) * 0.03 * step(0.0001, vRoad.w)) * step(ax, 16.0);
  roadWater = max(max(puddle, depth), roadSea);
  roadGloss = clamp(max(roadWater, wet * (0.3 + dampRing * 0.38) * (0.75 + grain.b * 0.4)), 0.0, 1.0);
  colour *= 1.0 - wet * (0.3 + dampRing * 0.25);
  colour = mix(colour, colour * vec3(0.5, 0.58, 0.58), puddle);
  float deep = smoothstep(0.02, 0.14, vRoad.w) * step(ax, 16.0);
  colour = mix(colour, vec3(0.018, 0.028, 0.028), deep * 0.72);
  float lap = vRoad.w + (fine.r - 0.5) * 0.03 + 0.004 * sin(uTime * 1.6 + s * 0.7);
  float foam = smoothstep(0.012, 0.015, lap) * smoothstep(0.022, 0.016, lap) * step(0.0005, vRoad.w) * smoothstep(0.55, 0.72, grain.r + fine.g * 0.25);
  colour = mix(colour, vec3(0.34, 0.36, 0.35), foam * 0.2);
  roadBump *= 1.0 - roadWater;
  diffuseColor.rgb = colour;

  float calm = max(puddle * 0.12, depth * (0.35 + deep * 0.5));
  roadRipple = vec2(0.0);
  if (calm > 0.004) roadRipple = ripple(vec2(x, s), 5.5, 0.05) * calm * 0.075;
  if (roadSea > 0.0) roadRipple += roadSea * (ripple(vec2(x, s), 23.0, 0.02) * 0.34 + ripple(vec2(x, s), 7.0, 0.05) * 0.2);

  float lampPhase = mod(s + step(0.0, -x) * 15.0, 30.0);
  lampPhase = min(lampPhase, 30.0 - lampPhase);
  float pool = max(0.0, 1.0 - length(vec2((ax - 7.6) / 5.5, lampPhase / 7.0)));
  roadGlow = colour * vec3(1.0, 0.6, 0.26) * pool * pool * 3.0 * quay;
  if (tunnel > 0.5) {
    float tube = mod(s, 8.0);
    tube = min(tube, 8.0 - tube);
    roadGlow += (colour + 0.006) * vec3(0.5, 0.95, 0.85) * (0.35 + 1.5 * smoothstep(3.6, 0.0, tube) * smoothstep(5.0, 0.0, abs(ax - 5.4)));
    float gapIndex = floor(s / ${GAP_SPACING}.0);
    vec2 sunlit = vec2(x - sin(gapIndex * 2.4) * 3.9, (mod(s, ${GAP_SPACING}.0) - ${GAP_SPACING / 2}.0) * 0.62);
    float beam = smoothstep(4.6, 1.2, length(sunlit) + (broad.r - 0.5) * 2.0);
    roadGlow += (colour + 0.01) * vec3(0.85, 1.0, 1.0) * beam * 9.0;
  }
}`;

const REFLECT = `
{
  vec3 toEye = normalize(cameraPosition - vRoadWorld);
  vec3 waveNormal = normalize(vec3(roadRipple.x, 1.0, roadRipple.y));
  float facing = 1.0 - clamp(dot(toEye, waveNormal), 0.0, 1.0);
  float fresnel = 0.03 + 0.97 * pow(facing, 5.0);
  vec3 reflected = vec3(0.0);
  #ifdef USE_FOG
    reflected = fogColor;
  #endif
  if (uHasReflection > 0.5) {
    vec4 projected = uReflectionMatrix * vec4(vRoadWorld, 1.0);
    vec2 uv = projected.xy / projected.w + roadRipple * vec2(0.35, 0.9);
    float blur = mix(4.2, 0.0, smoothstep(0.35, 0.95, roadGloss));
    vec3 sharp = textureLod(uReflection, uv, blur).rgb;
    reflected = sharp;
    if (roadWater < 0.9) reflected = mix(sharp, textureLod(uReflection, uv + vec2(0.0, 0.03 + blur * 0.012), blur + 1.5).rgb, 0.45 * (1.0 - roadWater));
  }
  // Water on asphalt stays dark: bright sky is compressed so it never bleaches the road, while neon keeps its colour.
  float glare = max(reflected.r, max(reflected.g, reflected.b));
  float sky = glare / (1.0 + glare * 1.9);
  reflected *= mix(sky / max(glare, 0.001), 0.85, roadSea);
  float mirror = min(fresnel, 0.62) * roadGloss * mix(0.5, 1.0, roadWater);
  outgoingLight = outgoingLight * (1.0 - mirror) + reflected * mirror * mix(1.0, 0.7, roadSea);
  outgoingLight += roadGlow;
}`;

export function createRoadMaterial(uniforms) {
  const material = new THREE.MeshStandardMaterial({ envMapIntensity: 0.4 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    useCheapReflections(shader, 0);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aRoad;\nvarying vec4 vRoad;\nvarying vec3 vRoadWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = aRoad;\nvRoadWorld = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <map_fragment>', SURFACE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.93, 0.2, roadGloss), 0.3, roadSea);')
      .replace(
        '#include <normal_fragment_maps>',
        'normal = normalize(normal + mat3(viewMatrix) * vec3(roadRipple.x - roadBump.x, 0.0, roadRipple.y - roadBump.y));',
      )
      .replace('#include <opaque_fragment>', `${REFLECT}\n#include <opaque_fragment>`);
  };
  return material;
}
