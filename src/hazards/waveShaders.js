import { DUST_LIGHT, PUFF_VERTEX } from './dustShader.js';

const output = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

/** Round heads around one random point per cell of space: how much a point lies on one, 0..1, and the slope of that. */
const HEADS = /* glsl */ `
  vec3 scatter(vec3 cell) {
    vec3 p = fract(cell * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }

  vec4 heads(vec3 at) {
    vec3 cell = floor(at);
    vec3 inside = at - cell;
    vec4 best = vec4(1.0, 0.0, 0.0, 0.0);
    for (int i = 0; i < 27; i++) {
      vec3 next = vec3(i % 3, (i / 3) % 3, i / 9) - 1.0;
      vec3 away = inside - next - scatter(cell + next);
      float reach = dot(away, away);
      if (reach < best.x) best = vec4(reach, away);
    }
    return vec4(1.0 - best.x, -2.0 * best.yzw);
  }
`;

/** Height and slope of the small heads at a place, from the two planes that face the surface most. */
const BOIL = /* glsl */ `
  vec4 plane(int axis, vec3 at, vec3 dx, vec3 dy) {
    ivec2 of = axis == 0 ? ivec2(2, 1) : axis == 1 ? ivec2(0, 2) : ivec2(0, 1);
    vec3 heads = textureGrad(billows, vec2(at[of.x], at[of.y]), vec2(dx[of.x], dx[of.y]), vec2(dy[of.x], dy[of.y])).rgb;
    vec4 found = vec4(heads.r, 0.0, 0.0, 0.0);
    found[of.x + 1] = heads.g * 2.0 - 1.0;
    found[of.y + 1] = heads.b * 2.0 - 1.0;
    return found;
  }

  vec4 boil(vec3 at, vec3 normal) {
    vec3 n = abs(normal);
    vec3 dx = dFdx(at);
    vec3 dy = dFdy(at);
    int least = n.x < n.y && n.x < n.z ? 0 : n.y < n.z ? 1 : 2;
    int a = (least + 1) % 3;
    int b = (least + 2) % 3;
    vec2 weight = max(vec2(n[a], n[b]) - 0.35, 0.02);
    return (plane(a, at, dx, dy) * weight.x + plane(b, at, dx, dy) * weight.y) / (weight.x + weight.y);
  }
`;

export const cloudVertex = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  attribute vec4 ridge;
  attribute float core;
  uniform sampler2D noise;
  uniform float time;
  uniform float squeeze;
  uniform float seaward;
  varying vec3 vNormal;
  varying vec3 vEye;
  varying vec3 vAt;
  varying vec4 vLook;
  varying vec4 vPlace;
  varying float vCore;
  ${HEADS}

  float rough(vec2 at) {
    return textureLod(noise, at, 4.0).r - 0.5;
  }

  void main() {
    float u = position.x;
    float seed = ridge.x * 0.3;
    float x = mix(u * (80.0 + 75.0 * u * u), u * 13.0, squeeze);
    float sea = seaward * smoothstep(-16.0, -60.0, x);

    float towers = smoothstep(-0.09, 0.09, rough(vec2(x / 240.0 + seed * 0.13, seed * 0.37 + time * 0.012)));
    float height = mix(ridge.y * mix(0.62, 1.3, towers) * (1.0 - 0.45 * sea), 15.0, squeeze);
    float depth = height * mix(0.65, 0.8, squeeze);
    float size = mix(ridge.z, 5.0, squeeze);
    float lobes = 5.0 * exp(-x * x / 170.0) - 4.0 + 26.0 * rough(vec2(x / 140.0 + seed, time * 0.03));
    float back = 0.7 * size + mix(ridge.x - lobes, ridge.x * 0.08, squeeze);

    float angle = 1.5707963 * position.y * (0.65 + 0.35 * position.y);
    vec3 shell = vec3(x, height * sin(angle), back + depth * (1.0 - cos(angle)));
    vec3 climb = normalize(vec3(0.0, height * cos(angle), depth * sin(angle)));
    vec3 outward = vec3(0.0, climb.z, -climb.y);

    vec3 drift = vec3(seed, 9.0 * time, -5.0 * time) * mix(1.0, 0.5, squeeze);
    vec4 big = heads((shell - drift) / size);
    vec4 small = heads((shell - drift * 1.3) / (size * 0.4) + 40.0);
    float swell = size * (0.62 * big.x + 0.2 * small.x) - core * 0.08 * size;
    vec3 slope = 0.62 * big.yzw + 0.5 * small.yzw;

    vec3 place = shell + outward * swell;
    vec4 mvPosition = modelViewMatrix * vec4(place, 1.0);
    vNormal = outward - slope + outward * dot(slope, outward);
    vEye = -mvPosition.xyz * mat3(modelViewMatrix);
    vAt = place - drift;
    vLook = vec4(big.x, small.x, position.y, abs(u));
    vCore = core;
    vPlace = vec4(place.xy, ridge.x, smoothstep(ridge.w, ridge.w + 34.0, place.y));
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

export const cloudFragment = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform sampler2D noise;
  uniform sampler2D billows;
  uniform float time;
  uniform vec4 flash;
  uniform vec3 sunward;
  varying vec3 vNormal;
  varying vec3 vEye;
  varying vec3 vAt;
  varying vec4 vLook;
  varying vec4 vPlace;
  varying float vCore;
  ${DUST_LIGHT}
  ${BOIL}

  void main() {
    vec3 rounded = normalize(vNormal);
    vec4 fine = boil(vAt / 23.0, rounded);
    vec4 finer = boil(vAt / 7.3 + 0.3, rounded);
    vec3 normal = normalize(rounded - fine.yzw * 1.6 - finer.yzw * 0.7);
    float broad = texture2D(noise, vAt.xy / 130.0).r;

    float deep = smoothstep(0.2, 0.75, vLook.x) * smoothstep(0.1, 0.65, vLook.y);
    float open = deep * smoothstep(0.4, 0.85, fine.x) * mix(0.55, 1.0, smoothstep(0.45, 0.85, finer.x));
    vec3 color = litDust(normal, sunward, vPlace.y, open * mix(0.25, 1.0, vPlace.w), smoothstep(0.5, 0.7, broad) * 0.85);

    float front = step(vPlace.z, 1.0);
    vec2 fromFlash = (vPlace.xy - flash.xy) / flash.z;
    float burst = flash.w * exp(-dot(fromFlash, fromFlash)) * front;
    float ember = smoothstep(0.62, 0.72, broad) * smoothstep(18.0, 3.0, vPlace.y) * front;
    float inside = pow(1.0 - open, 6.0);
    color += vec3(3.4, 0.95, 0.15) * inside * ember + dust * vec3(3.0, 1.1, 0.34) * burst * (0.35 + 0.65 * open);

    float facing = dot(rounded, normalize(vEye));
    float alpha = max(vCore, smoothstep(-0.05, 0.45, facing + (fine.x - 0.75) * 0.5) * smoothstep(0.0, 1.2, vPlace.y + (fine.x - 0.75) * 3.0));
    alpha *= smoothstep(1.0, 0.85, vLook.z) * smoothstep(1.0, 0.8, vLook.w);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(color, alpha);
    #include <fog_fragment>
  }
`;

/** centre and size, then how the puff looks: its seed and how thick it is. */
export const puffVertex = /* glsl */ `
  attribute vec4 centre;
  attribute vec2 look;
  ${PUFF_VERTEX}

  void main() {
    vec4 mvPosition = puffCorner(centre.xyz, centre.ww, vec2(0.0, 1.0), look.x, look.y);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

export const veilVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const veilFragment = /* glsl */ `
  uniform sampler2D noise;
  uniform float time;
  uniform float strength;
  uniform vec3 dustDark;
  uniform vec3 dustLight;
  varying vec2 vUv;
  void main() {
    vec2 centred = (vUv - 0.5) * 2.0;
    float edge = length(centred * vec2(0.85, 0.75));
    vec2 flow = centred / (0.4 + edge);
    float billow = texture2D(noise, flow * 0.45 + vec2(time * 0.11, -time * 0.23)).r;
    float alpha = smoothstep(0.55, 1.2, edge + (billow - 0.5) * 1.1) * strength;
    if (alpha < 0.01) discard;
    vec3 color = mix(dustDark, dustLight, smoothstep(0.3, 0.75, billow));
    gl_FragColor = vec4(color, alpha * 0.85);
    ${output}
  }
`;
