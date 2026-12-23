import * as THREE from 'three';

const PARS = `
varying vec4 vRoad;
varying vec3 vRoadWorld;
uniform sampler2D uNoise;
uniform sampler2D uReflection;
uniform mat4 uReflectionMatrix;
uniform float uHasReflection;
uniform float uWetness;
uniform float uTime;
float roadGloss;
float roadWater;
vec3 roadGlow;
vec2 roadRipple;

float line(float value, float centre, float width) {
  float blur = fwidth(value) + 0.001;
  return 1.0 - smoothstep(width - blur, width + blur, abs(value - centre));
}`;

// vRoad: x across the road, s along it, zone surface (0 city, 1 tunnel, 2 coast), water depth.
const SURFACE = `
{
  float x = vRoad.x;
  float s = vRoad.y;
  float ax = abs(x);
  float coast = step(1.5, vRoad.z);
  float tunnel = step(0.5, vRoad.z) * (1.0 - coast);
  vec4 broad = texture2D(uNoise, vec2(x, s) / 41.0);
  vec4 fine = texture2D(uNoise, vec2(x, s) / 7.0);
  vec4 grain = texture2D(uNoise, vec2(x, s) / 2.3);
  float asphalt = 1.0 - step(7.66, ax);
  float walk = step(7.66, ax) * (1.0 - step(12.0, ax));

  vec3 colour = vec3(0.034, 0.036, 0.04) * (0.65 + grain.b * 0.75);
  float patchMask = smoothstep(0.66, 0.68, texture2D(uNoise, vec2(x / 23.0, s / 61.0)).g);
  colour *= 1.0 - patchMask * 0.45;
  float crack = (1.0 - fine.a) * smoothstep(0.45, 0.65, broad.g);
  colour *= 1.0 - crack * 0.85;
  float tracks = 1.0 - smoothstep(0.25, 0.7, abs(mod(x, 3.6) - 1.8 - 0.0) );
  float worn = 0.55 + grain.b * 0.9;
  float dash = step(fract(s / 9.0), 0.5);
  float white = max(line(ax, 3.6, 0.09) * dash, line(ax, 7.25, 0.1));
  float yellow = max(line(x, 0.17, 0.07), line(x, -0.17, 0.07));
  colour = mix(colour, vec3(0.5, 0.52, 0.52), white * worn * 0.75 * (1.0 - coast * 0.3));
  colour = mix(colour, vec3(0.55, 0.32, 0.03), yellow * worn * 0.85);

  float tile = max(line(fract(s / 2.0), 0.0, 0.015), line(fract(ax / 1.45), 0.0, 0.02));
  vec3 pavement = vec3(0.085, 0.084, 0.082) * (0.55 + grain.b * 0.5 + broad.r * 0.4) * (1.0 - tile * 0.6) * (1.0 - crack * 0.6);
  vec3 lot = vec3(0.04, 0.038, 0.035) * (0.4 + fine.g * 1.3);
  colour = asphalt * colour + walk * pavement + (1.0 - asphalt - walk) * lot;
  colour = mix(colour, vec3(0.3, 0.3, 0.3), line(ax, 7.7, 0.12) * worn);

  float drift = smoothstep(0.46, 0.72, texture2D(uNoise, vec2(x / 17.0, s / 53.0)).r + smoothstep(4.0, 9.0, ax) * 0.22);
  vec3 sand = vec3(0.42, 0.22, 0.085) * (0.7 + grain.b * 0.35 + fine.r * 0.35);
  float loose = coast * max(drift, 1.0 - asphalt - walk);
  colour = mix(colour, sand * (walk > 0.5 ? 0.85 : 1.0), loose);
  float sea = coast * smoothstep(31.0, 33.0, -x + (broad.r - 0.5) * 8.0);
  float surf = coast * smoothstep(3.5, 0.0, abs(-x - 33.0 + (broad.r - 0.5) * 8.0 + sin(uTime * 0.9 + s * 0.11) * 1.2)) * fine.g;
  colour = mix(colour, vec3(0.012, 0.03, 0.035), sea);
  colour += surf * vec3(0.55, 0.45, 0.35);

  float wet = uWetness * (1.0 - coast);
  float puddle = smoothstep(0.5, 0.72, broad.r * 0.75 + fine.g * 0.25 + tracks * 0.06) * wet;
  float depth = smoothstep(0.0, 0.14, vRoad.w) * step(ax, 12.0);
  roadWater = max(depth, sea);
  float shore = smoothstep(0.005, 0.03, depth) * (1.0 - smoothstep(0.1, 0.55, depth + (fine.r - 0.5) * 0.4));
  roadGloss = clamp(max(puddle, roadWater) + wet * 0.35 * (asphalt + walk), 0.0, 1.0);
  colour *= 1.0 - wet * 0.45 - puddle * 0.25;
  colour = mix(colour, vec3(0.018, 0.028, 0.03), depth * 0.8);
  colour = mix(colour, vec3(0.16, 0.19, 0.21), shore * smoothstep(0.45, 0.7, grain.r + fine.g * 0.3) * step(vRoad.w, 1.0));
  diffuseColor.rgb = colour;

  vec2 flow = vec2(x, s) / 6.0;
  vec2 a = texture2D(uNoise, flow + vec2(uTime * 0.11, uTime * 0.07)).rg;
  vec2 b = texture2D(uNoise, flow * 1.7 - vec2(uTime * 0.09, -uTime * 0.13)).rg;
  roadRipple = (a + b - 1.0) * (roadWater * 0.07 + 0.006) + sea * (broad.rg + a - 1.0) * 0.14 + (grain.rg - 0.5) * 0.012 * (1.0 - max(puddle, roadWater));

  float lampPhase = mod(s + step(0.0, -x) * 15.0, 30.0);
  lampPhase = min(lampPhase, 30.0 - lampPhase);
  float pool = max(0.0, 1.0 - length(vec2((ax - 7.6) / 5.5, lampPhase / 7.0)));
  roadGlow = colour * vec3(1.0, 0.62, 0.28) * pool * pool * 5.0 * (1.0 - coast) * (1.0 - tunnel);
  float tube = mod(s, 8.0);
  tube = min(tube, 8.0 - tube);
  roadGlow += (colour + 0.006) * vec3(0.55, 0.95, 0.88) * tunnel * (0.5 + 2.2 * smoothstep(3.6, 0.0, tube) * smoothstep(5.0, 0.0, abs(ax - 5.4)));
}`;

const REFLECT = `
{
  vec3 toEye = normalize(cameraPosition - vRoadWorld);
  vec3 waveNormal = normalize(vec3(roadRipple.x * 2.0, 1.0, roadRipple.y * 2.0));
  float fresnel = 0.03 + 0.97 * pow(1.0 - clamp(dot(toEye, waveNormal), 0.0, 1.0), 4.0);
  vec3 reflected = vec3(0.0);
  #ifdef USE_FOG
    reflected = fogColor * 1.1;
  #endif
  if (uHasReflection > 0.5) {
    vec4 projected = uReflectionMatrix * vec4(vRoadWorld, 1.0);
    vec2 uv = projected.xy / projected.w + roadRipple * vec2(1.0, 2.5);
    float blur = mix(4.0, 0.3, clamp(roadGloss * 1.3 - 0.25, 0.0, 1.0));
    vec3 sharp = textureLod(uReflection, uv, blur).rgb;
    vec3 streak = textureLod(uReflection, uv + vec2(0.0, 0.025 + blur * 0.012), blur + 1.0).rgb;
    reflected = mix(sharp, streak, 0.45);
  }
  float ocean = step(1.5, vRoad.z) * step(vRoad.x, -30.0);
  outgoingLight += reflected * fresnel * roadGloss * mix(0.65, max(0.0, 0.16 + roadRipple.x * 4.0), ocean);
  outgoingLight += roadGlow;
}`;

export function createRoadMaterial(uniforms) {
  const material = new THREE.MeshStandardMaterial({ envMapIntensity: 0.4 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aRoad;\nvarying vec4 vRoad;\nvarying vec3 vRoadWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = aRoad;\nvRoadWorld = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <map_fragment>', SURFACE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.92, 0.22, roadGloss), 0.6, step(1.5, vRoad.z) * step(vRoad.x, -30.0));')
      .replace(
        '#include <normal_fragment_maps>',
        'normal = normalize(normal + mat3(viewMatrix) * vec3(roadRipple.x, 0.0, roadRipple.y) * 2.5);',
      )
      .replace('#include <opaque_fragment>', `${REFLECT}\n#include <opaque_fragment>`);
  };
  return material;
}
