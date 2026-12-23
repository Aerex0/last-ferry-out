import * as THREE from 'three';

const vertex = (motion) => `
attribute vec4 aInfo;
uniform float uTime;
varying vec2 vUv;
varying vec3 vTint;
varying vec4 vInfo;
varying float vAge;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vInfo = aInfo;
  vTint = instanceColor;
  vec3 centre = instanceMatrix[3].xyz;
  vec2 size = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
  vAge = 0.0;
  ${motion}
  vec4 mvPosition = viewMatrix * vec4(centre, 1.0);
  mvPosition.xy += position.xy * size;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const fragment = (body) => `
uniform float uTime;
uniform sampler2D uNoise;
varying vec2 vUv;
varying vec3 vTint;
varying vec4 vInfo;
varying float vAge;
#include <fog_pars_fragment>
void main() {
  vec2 centred = vUv * 2.0 - 1.0;
  ${body}
}`;

// Smoke: aInfo = phase, rise height, seed. Puffs climb and drift in the wind.
const SMOKE_MOTION = `
  vAge = fract(uTime * 0.035 + aInfo.x);
  centre.y += vAge * aInfo.y;
  centre.x += vAge * vAge * aInfo.y * 0.45;
  size *= 0.45 + vAge * 1.9;`;

const SMOKE_BODY = `
  float billow = texture2D(uNoise, vUv * 0.55 + vec2(vInfo.z, vInfo.z * 3.0 - uTime * 0.012)).r;
  float body = smoothstep(1.0, 0.15, length(centred) + (billow - 0.5) * 1.5);
  float alpha = body * smoothstep(0.0, 0.08, vAge) * (1.0 - vAge) * 0.8;
  vec3 ember = vec3(1.0, 0.3, 0.05) * smoothstep(0.25, 0.0, vAge) * 0.5;
  gl_FragColor = vec4(vTint * (0.5 + billow) + ember, alpha);
  #include <fog_fragment>`;

const FLAME_BODY = `
  float flicker = texture2D(uNoise, vec2(vUv.x * 0.8 + vInfo.x, vUv.y * 0.6 - uTime * 0.9)).g;
  float shape = 1.0 - length(vec2(centred.x * (1.0 + vUv.y), centred.y * 0.8 + 0.2));
  float heat = clamp(shape * 1.8 + (flicker - 0.55) * 1.8, 0.0, 1.0);
  vec3 colour = mix(vec3(1.0, 0.16, 0.01), vec3(1.0, 0.7, 0.25), heat) * heat * 6.0;
  gl_FragColor = vec4(colour, smoothstep(0.02, 0.25, heat));
  #include <fog_fragment>`;

// Glow: aInfo.x = strength, aInfo.y = flicker seed (0 = steady).
const GLOW_BODY = `
  float halo = pow(max(0.0, 1.0 - length(centred)), 2.2);
  float flicker = vInfo.y > 0.0 ? 0.65 + 0.35 * sin(uTime * 13.0 + vInfo.y) * sin(uTime * 7.3 + vInfo.y * 3.0) : 1.0;
  float strength = halo * vInfo.x * flicker;
  #ifdef USE_FOG
    strength *= exp(-pow(fogDensity * 0.6 * vFogDepth, 2.0));
  #endif
  gl_FragColor = vec4(vTint * strength, 1.0);`;

const create = (uniforms, motion, body, blending) =>
  new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: uniforms.uTime, uNoise: uniforms.uNoise },
    vertexShader: vertex(motion),
    fragmentShader: fragment(body),
    blending,
    transparent: true,
    depthWrite: false,
    fog: true,
  });

export const createBillboardMaterials = (uniforms) => ({
  smoke: create(uniforms, SMOKE_MOTION, SMOKE_BODY, THREE.NormalBlending),
  flame: create(uniforms, '', FLAME_BODY, THREE.NormalBlending),
  glow: create(uniforms, '', GLOW_BODY, THREE.AdditiveBlending),
});
