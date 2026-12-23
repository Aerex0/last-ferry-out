import * as THREE from 'three';
import { float } from './glslNumber.js';
import { HASH } from './shaderNoise.js';

const GRAIN = 0.012;

/** What every way of showing the picture shares; its luma is in alpha. */
const FINISH = /* glsl */ `
  uniform sampler2D source;
  uniform vec2 texel;
  uniform float seed;
  varying vec2 vUv;
  ${HASH}

  vec4 take(float x, float y) {
    return texture2D(source, vUv + vec2(x, y) * texel);
  }

  // Strongest in the darker midtones; the floor of half a step breaks up banding everywhere.
  vec4 addGrain(vec3 color, float luma) {
    float noise = hash(gl_FragCoord.xy + seed) * 2.0 - 1.0;
    noise = sign(noise) * (1.0 - sqrt(1.0 - abs(noise)));
    return vec4(color + noise * max(${float(GRAIN)} * 2.6 * sqrt(luma) * (1.0 - luma), 0.002), 1.0);
  }
`;

/**
 * For a multisampled picture, which has no stair steps left: contrast-adaptive sharpening after AMD CAS, kept within
 * the range of the neighbours, so that it cannot draw halos. Also scales a supersampled picture down to the canvas.
 */
const PRESENT = /* glsl */ `
  const float SHARPNESS = 0.18;
  ${FINISH}

  void main() {
    vec4 here = take(0.0, 0.0);
    float n = take(0.0, 1.0).a, s = take(0.0, -1.0).a, e = take(1.0, 0.0).a, w = take(-1.0, 0.0).a;
    float low = min(here.a, min(min(n, s), min(e, w)));
    float high = max(here.a, max(max(n, s), max(e, w)));
    float lobe = -SHARPNESS * sqrt(clamp(min(low, 1.0 - high) / max(high, 0.001), 0.0, 1.0));
    float sharpened = clamp((here.a + (n + s + e + w) * lobe) / (1.0 + 4.0 * lobe), low, high);
    gl_FragColor = addGrain(here.rgb + sharpened - here.a, here.a);
  }
`;

/**
 * Edge filter after FXAA 3.11 (Timothy Lottes): finds the direction and the ends of a stair step, then shifts the
 * sample across the edge by the part of the pixel the ideal line would cover. Everything else is sharpened instead,
 * except for noise, and by too little to draw halos.
 */
const EDGES = /* glsl */ `
  const float CONTRAST = 0.0625;
  const float RELATIVE = 0.15;
  const float SOFTEN = 0.3;
  const float SHARPNESS = 0.35;
  const float SHARPEST = 0.02;
  const float NOISE = 0.016;
  ${FINISH}

  float stepLength(int i) {
    return i < 1 ? 1.0 : i < 2 ? 1.5 : i < 5 ? 2.0 : 5.0;
  }

  vec2 towardsLine(float m, float n, float s, float e, float w, float contrast) {
    #ifdef QUICK
      float soften = 0.0;
      bool level = abs(n + s - 2.0 * m) >= abs(e + w - 2.0 * m);
    #else
      float ne = take(1.0, 1.0).a, nw = take(-1.0, 1.0).a, se = take(1.0, -1.0).a, sw = take(-1.0, -1.0).a;
      float mean = (2.0 * (n + s + e + w) + ne + nw + se + sw) / 12.0;
      float soften = smoothstep(0.0, 1.0, min(abs(mean - m) / contrast, 1.0));
      soften *= soften * SOFTEN;
      bool level = 2.0 * abs(n + s - 2.0 * m) + abs(ne + se - 2.0 * e) + abs(nw + sw - 2.0 * w)
        >= 2.0 * abs(e + w - 2.0 * m) + abs(ne + nw - 2.0 * n) + abs(se + sw - 2.0 * s);
    #endif
    float above = level ? n : e, below = level ? s : w;
    float side = abs(above - m) >= abs(below - m) ? 1.0 : -1.0;
    float other = side > 0.0 ? above : below;
    float middle = (m + other) * 0.5;
    float limit = abs(other - m) * 0.25;
    vec2 across = level ? vec2(0.0, texel.y * side) : vec2(texel.x * side, 0.0);
    vec2 along = level ? vec2(texel.x, 0.0) : vec2(0.0, texel.y);

    vec2 start = vUv + across * 0.5;
    vec2 reach = vec2(0.0);
    vec2 delta = vec2(0.0);
    bvec2 ended = bvec2(false);
    for (int i = 0; i < STEPS; i++) {
      if (all(ended)) break;
      float stride = stepLength(i);
      if (!ended.x) { reach.x += stride; delta.x = texture2D(source, start + along * reach.x).a - middle; }
      if (!ended.y) { reach.y += stride; delta.y = texture2D(source, start - along * reach.y).a - middle; }
      ended = greaterThanEqual(abs(delta), vec2(limit));
    }
    float nearest = min(reach.x, reach.y);
    float endDelta = reach.x < reach.y ? delta.x : delta.y;
    bool ownSide = (endDelta < 0.0) != (m < middle);
    float shift = ownSide ? 0.5 - nearest / (reach.x + reach.y) : 0.0;
    return across * max(shift, soften);
  }

  void main() {
    vec4 here = take(0.0, 0.0);
    float m = here.a, n = take(0.0, 1.0).a, s = take(0.0, -1.0).a, e = take(1.0, 0.0).a, w = take(-1.0, 0.0).a;
    float high = max(m, max(max(n, s), max(e, w)));
    float contrast = high - min(m, min(min(n, s), min(e, w)));
    if (contrast < max(CONTRAST, high * RELATIVE)) {
      float detail = 4.0 * m - n - s - e - w;
      detail -= clamp(detail, -NOISE, NOISE);
      gl_FragColor = addGrain(here.rgb + clamp(SHARPNESS * detail, -SHARPEST, SHARPEST), m);
      return;
    }
    here = texture2D(source, vUv + towardsLine(m, n, s, e, w, contrast));
    gl_FragColor = addGrain(here.rgb, here.a);
  }
`;

/** Puts the finished picture on the canvas: without stair steps, sharp and with a little grain. */
export function createDisplay(pass) {
  const image = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const uniforms = { source: { value: image.texture }, texel: { value: new THREE.Vector2() }, seed: { value: 0 } };
  const material = (name, fragmentShader, defines = {}) => pass.material({ name, fragmentShader, defines, uniforms });
  const present = material('present', PRESENT);
  const edges = material('edges', EDGES, { STEPS: 6 });
  const quickEdges = material('quick edges', EDGES, { STEPS: 3, QUICK: 1 });
  const materials = [present, edges, quickEdges];
  let chosen = edges;

  return {
    image,
    setSize(width, height, { multisampled, quick }) {
      image.setSize(width, height);
      uniforms.texel.value.set(1 / width, 1 / height);
      chosen = multisampled ? present : quick ? quickEdges : edges;
    },
    render(frame, everything) {
      uniforms.seed.value = frame * 17.3;
      if (everything) for (const other of materials) pass.render(other, null);
      pass.render(chosen, null);
    },
  };
}
