import * as THREE from 'three';

/** The surface lies this far above the wet sand of the road's shader, and the beach shows through its edge. */
const LEVEL = -0.8;
const EDGE = -33;
const HORIZON = -640;
/** Slices of the sea along the road, in metres. */
export const SLICE = 10;
/** A slice widens by this much per metre out to sea, so that no gap opens between slices on the outside of a bend. */
const SPREAD = 0.024;

const columns = () => {
  const xs = [];
  for (let x = EDGE; x > -96; x -= 1.4) xs.push(x);
  for (let x = -100; x > HORIZON; x *= 1.28) xs.push(x);
  return [...xs, HORIZON];
};

/** Lies along the road beside x = 0. The far side comes first, so that waves cover what lies behind them. */
export function seaSlice() {
  const xs = columns().reverse();
  const rows = 4;
  const position = xs.flatMap((x) => Array.from({ length: rows }, (_, row) => [x, LEVEL, (row / (rows - 1) - 0.5) * (SLICE + SPREAD * (EDGE - x))]).flat());
  const index = [];
  for (let column = 0; column < xs.length - 1; column++) {
    for (let row = 0; row < rows - 1; row++) {
      const a = column * rows + row;
      index.push(a, a + 1, a + rows, a + 1, a + rows + 1, a + rows);
    }
  }
  const slice = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  return slice.setIndex(index);
}

const BREAKERS = `
// Breakers that roll towards the beach: how high the water stands, and how much of it is foam.
vec2 breaker(vec2 at) {
  vec4 slow = textureLod(uNoise, vec2(at.y / 260.0, 0.37), 0.0);
  float run = (at.x - uTime * 3.4) / 19.0 + slow.r * 2.4;
  float number = floor(run);
  float along = fract(run);
  float size = smoothstep(0.25, 0.75, textureLod(uNoise, vec2(at.y / 118.0 + number * 0.37, number * 0.613), 0.0).g);
  float shoal = smoothstep(-112.0, -62.0, at.x) * smoothstep(-35.0, -43.0, at.x);
  float rise = smoothstep(0.0, 0.7, along) * smoothstep(1.0, 0.82, along);
  float broken = smoothstep(0.35, 0.8, size) * smoothstep(-82.0, -58.0, at.x);
  float foam = broken * (smoothstep(0.62, 0.74, along) * smoothstep(1.0, 0.9, along) + 0.45 * smoothstep(0.1, 0.62, along) * step(along, 0.7));
  return vec2(rise * rise * size * shoal, foam);
}`;

const VERTEX = `
attribute float aAlong;
uniform float uTime;
uniform sampler2D uNoise;
varying vec3 vPlace;
varying vec2 vAt;
varying vec3 vSwell;
#include <fog_pars_vertex>
${BREAKERS}
void main() {
  vec4 place = instanceMatrix * vec4(position, 1.0);
  vAt = vec2(position.x, aAlong - position.z);
  vec2 here = breaker(vAt);
  place.y += here.x * 1.15;
  vec2 lean = (here.x - breaker(vAt + vec2(0.9, 0.0)).x) * instanceMatrix[0].xz;
  vSwell = vec3(lean, here.x);
  vPlace = place.xyz;
  vec4 mvPosition = viewMatrix * place;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAGMENT = `
uniform float uTime;
uniform sampler2D uNoise;
uniform sampler2D uRipple;
varying vec3 vPlace;
varying vec2 vAt;
varying vec3 vSwell;
#include <fog_pars_fragment>
${BREAKERS}

vec2 ripple(vec2 at, vec2 drift, float sharpen) {
  return texture2D(uRipple, at + uTime * drift, sharpen).rg * 2.0 - 1.0;
}

void main() {
  vec4 patches = texture2D(uNoise, vPlace.xz / 173.0 + uTime * 0.002);
  float edge = vAt.x + (texture2D(uNoise, vPlace.xz / 13.0).g - 0.5) * 5.0 + sin(uTime * 0.7 + vAt.y * 0.11) * 0.8;
  float cover = smoothstep(${EDGE - 1.5}, ${EDGE - 5}.0, edge);
  if (cover <= 0.0) discard;

  vec3 toEye = cameraPosition - vPlace;
  float away = length(toEye);
  toEye /= away;
  mat2 turned = mat2(0.8, 0.6, -0.6, 0.8);
  vec2 lean = ripple(turned * vPlace.xz / 27.0, vec2(0.02, 0.011), -1.5) * 0.12 + ripple(vPlace.zx / 9.0, vec2(-0.03, 0.04), -2.0) * 0.16 + ripple(turned * vPlace.zx / 2.9, vec2(0.05, -0.07), -2.5) * 0.14;
  lean = lean * (0.55 + patches.r * 0.9) + vSwell.xy * 1.6;
  vec3 up = normalize(vec3(lean.x, 1.0, lean.y));
  float facing = max(dot(up, toEye), 0.0);
  float mirror = 0.03 + 0.8 * pow(1.0 - facing, 4.0);
  vec3 ray = reflect(-toEye, up);
  ray.y = abs(ray.y);
  float toSun = max(dot(ray, fogSun.xyz), 0.0);

  vec3 water = mix(vec3(0.03, 0.055, 0.05), vec3(0.13, 0.17, 0.11), vSwell.z);
  vec3 colour = mix(water, (fogColor + fogLight(toSun)) * 0.72, mirror);
  colour += fogSunColor.rgb * fogSun.w * (pow(toSun, 420.0) * 22.0 + pow(toSun, 40.0) * 0.35);

  float lace = texture2D(uNoise, vPlace.xz / 3.7 + vec2(uTime * 0.03, 0.0)).r * 0.6 + texture2D(uNoise, vPlace.xz / 1.3).g * 0.4;
  float wash = smoothstep(${EDGE - 9}.0, ${EDGE - 3}.0, edge);
  float foam = smoothstep(0.62, 0.3, lace) * clamp(breaker(vAt).y + wash * 0.75, 0.0, 1.0);
  colour = mix(colour, (fogColor + fogSunColor.rgb * fogSun.w * 0.55) * 1.25, foam * 0.85);
  gl_FragColor = vec4(colour, cover);
  #include <fog_fragment>
}`;

/** The open sea beside the beach: breakers, foam, and the sun's glitter on the ripples. */
export function createSeaMaterial({ uNoise, uRipple, uTime }) {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uNoise, uRipple, uTime },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    fog: true,
    transparent: true,
  });
}
