import * as THREE from 'three';
import { createColorTable, LOOK_UP } from './colorTable.js';
import { READ_MASK } from './emissiveMask.js';
import { float } from './glslNumber.js';
import { LENS } from './lensShader.js';
import { HASH, SPREAD_NOISE } from './shaderNoise.js';

const DUST = new THREE.Vector3(0.42, 0.31, 0.21);
/** Metres of clear air in front of the camera, and how far one sees through the rest. */
const AIR = { clear: 35, sight: 220 };

/** Everything that turns scene light into a display picture, in one pass. Alpha is luma for the edge filter. */
const COMPOSITE = /* glsl */ `
  uniform sampler2D scene;
  uniform sampler2D depth;
  uniform sampler2D streaks;
  uniform sampler2D light;
  uniform sampler2D openness;
  uniform vec2 texel;
  uniform vec2 inverseRange;
  uniform float time;
  uniform float aspect;
  uniform float travel;
  uniform float fringe;
  uniform float glow;
  uniform float contact;
  uniform float air;
  uniform vec3 airColor;
  uniform float exposure;
  uniform float vignette;
  uniform float danger;
  uniform float dust;
  uniform vec3 dustColor;
  varying vec2 vUv;

  ${SPREAD_NOISE}
  ${HASH}
  ${READ_MASK}
  ${LENS}
  ${LOOK_UP}

  float brightest(vec3 color) {
    return max(color.r, max(color.g, color.b));
  }

  float valueNoise(vec2 p) {
    vec2 cell = floor(p);
    vec2 t = fract(p);
    t = t * t * (3.0 - 2.0 * t);
    return mix(
      mix(hash(cell), hash(cell + vec2(1.0, 0.0)), t.x),
      mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), t.x),
      t.y
    );
  }

  /** The cloud swallowing the picture from its edges. */
  vec3 closeIn(vec3 color, float radius) {
    vec2 at = (vUv - 0.5) * vec2(aspect, 1.0) * 3.0;
    float billow = valueNoise(at + vec2(time * 0.35, -time * 0.5)) * 0.6;
    billow += valueNoise(at * 2.3 - vec2(time * 0.6, time * 0.2)) * 0.4;
    float cover = smoothstep(1.15 - dust * 0.95, 1.5 - dust * 0.6, radius + (billow - 0.5) * 0.7);
    return mix(color, dustColor * (0.35 + billow), cover * dust * 0.92);
  }

  void main() {
    vec2 uv = vUv;
    float shade = 1.0;
    float at = texture2D(depth, vUv).r;
    float closeness = mix(inverseRange.x, inverseRange.y, at);
    #ifdef EXTRAS
      if (haze > 0.0) uv += shimmer(uv, closeness);
      if (rain > 0.0) {
        vec3 drop = raindrops(vUv);
        uv += drop.xy;
        shade += drop.z;
      }
    #endif

    vec2 fromCentre = vUv - 0.5;
    float corner = dot(fromCentre, fromCentre) * 2.0;
    vec4 here = texture2D(scene, uv);
    // Multisampling can evaluate a material just outside its triangle, where some give no number at all.
    if (!(brightest(here.rgb) < 10000.0)) here = texture2D(scene, uv + 2.0 * texel);
    vec3 color = here.rgb;
    #ifdef EXTRAS
      vec2 shift = fromCentre * fringe * corner;
      if (dot(shift, shift) > 1e-7) {
        color.r = texture2D(scene, uv - shift).r;
        color.b = texture2D(scene, uv + shift).b;
      }
      if (travel > 0.0) {
        vec4 streak = texture2D(streaks, uv);
        color = mix(color, streak.rgb, streak.a);
      }
      if (contact > 0.0) {
        // Lamps and sunlit surfaces do not live off the light of the sky.
        float spared = smoothstep(0.4, 1.6, brightest(color)) * min(0.6 + ownLight(here.a), 1.0);
        color *= mix(1.0, texture2D(openness, uv).r, bareness(here.a) * (1.0 - spared));
      }
    #endif
    // Lit air pales what is far, while near things keep their blacks: this is what gives a city its size.
    float distant = 1.0 - exp(min(${float(AIR.clear)} - 1.0 / closeness, 0.0) / ${float(AIR.sight)});
    if (at < 1.0) color = mix(color, airColor, air * distant * bareness(here.a));
    if (glow > 0.0) color += texture2D(light, vUv).rgb;

    color = filmColor(color * exposure * shade * (1.0 - vignette * smoothstep(0.1, 1.1, corner)));

    float radius = length(fromCentre) * 1.4142;
    if (danger > 0.0) color = mix(color, color * vec3(0.34, 0.12, 0.05), danger * smoothstep(0.45, 1.05, radius));
    if (dust > 0.001) color = closeIn(color, radius);

    color += (spreadNoise(gl_FragCoord.xy) - 0.5) / 255.0;
    gl_FragColor = vec4(color, dot(color, vec3(0.2126, 0.7152, 0.0722)));
  }
`;

const LEVELS = [
  'time', 'flow', 'travel', 'fringe', 'glow', 'contact', 'air', 'exposure', 'vignette', 'danger', 'dust', 'haze', 'rain',
];

export function createComposite(pass, sceneTarget, { streaks, light, openness, view }) {
  const colorTable = createColorTable(pass);
  const uniforms = {
    scene: { value: sceneTarget.texture },
    depth: { value: sceneTarget.depthTexture },
    texel: { value: new THREE.Vector2() },
    streaks: { value: streaks },
    light: { value: light },
    openness: { value: openness },
    inverseRange: { value: view.inverseRange },
    aspect: view.aspect,
    horizon: { value: 0 },
    colorTable: { value: colorTable.texture },
    airColor: { value: new THREE.Vector3() },
    dustColor: { value: new THREE.Vector3() },
  };
  for (const name of LEVELS) uniforms[name] = { value: 0 };
  // Extras slow an integrated GPU down even while they are switched off, so there is a program without them.
  const plain = pass.material({ name: 'composite', fragmentShader: COMPOSITE, uniforms });
  const full = pass.material({ name: 'composite', fragmentShader: COMPOSITE, uniforms, defines: { EXTRAS: 1 } });

  return {
    render(target, levels, atmosphere, everything) {
      for (const name of LEVELS) uniforms[name].value = levels[name];
      uniforms.texel.value.set(1 / target.width, 1 / target.height);
      uniforms.horizon.value = view.horizon;
      uniforms.airColor.value.fromArray(atmosphere.fogColor);
      uniforms.dustColor.value.fromArray(atmosphere.fogColor).lerp(DUST, 0.5);
      colorTable.render(levels, atmosphere);
      const extras = levels.haze + levels.rain + levels.fringe + levels.travel + levels.contact;
      if (everything || extras === 0) pass.render(plain, target);
      if (everything || extras > 0) pass.render(full, target);
    },
  };
}
