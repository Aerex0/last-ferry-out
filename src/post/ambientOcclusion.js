import * as THREE from 'three';
import { float } from './glslNumber.js';

/** Metres within which surfaces shade each other, and metres beyond which nothing is left of it. */
const RADIUS = 2.2;
const LIMIT = 180;
const STRENGTH = 2.2;
const TAPS = 9;
const GOLDEN_ANGLE = 2.39996;
const TURN = [Math.cos(GOLDEN_ANGLE), Math.sin(GOLDEN_ANGLE), -Math.sin(GOLDEN_ANGLE), Math.cos(GOLDEN_ANGLE)];

/**
 * Scalable ambient obscurance (McGuire et al. 2012): how much of the open sky the surfaces around a point take away,
 * judged from depth alone. The start of each spiral differs within blocks of four by four pixels, which the blur evens
 * out again. Green carries the inverse distance for the blur.
 */
const GATHER = /* glsl */ `
  uniform highp sampler2D depth;
  uniform vec2 texel;
  uniform vec2 inverseRange;
  uniform vec2 lens;
  uniform float fogDensity;
  varying vec2 vUv;

  float inverseDistance(vec2 uv) {
    return mix(inverseRange.x, inverseRange.y, texture2D(depth, uv).r);
  }

  vec3 positionAt(vec2 uv) {
    return vec3((uv * 2.0 - 1.0) * lens, -1.0) / inverseDistance(uv);
  }

  vec3 nearer(vec3 a, vec3 b) {
    return abs(a.z) < abs(b.z) ? a : b;
  }

  void main() {
    float closeness = inverseDistance(vUv);
    gl_FragColor = vec4(1.0, closeness, 0.0, 1.0);
    if (closeness * ${float(LIMIT)} < 1.0) return;

    vec3 here = positionAt(vUv);
    vec3 acrossX = nearer(positionAt(vUv + vec2(texel.x, 0.0)) - here, here - positionAt(vUv - vec2(texel.x, 0.0)));
    vec3 acrossY = nearer(positionAt(vUv + vec2(0.0, texel.y)) - here, here - positionAt(vUv - vec2(0.0, texel.y)));
    vec3 normal = normalize(cross(acrossX, acrossY));

    ivec2 pixel = ivec2(gl_FragCoord.xy) & 3;
    float start = float(((pixel.x + pixel.y) & 3) * 4 + pixel.x) / 16.0;
    vec2 reach = min(${float(RADIUS)} * closeness / (2.0 * lens), vec2(0.2));
    vec2 heading = vec2(cos(start * 6.2832), sin(start * 6.2832));
    float closed = 0.0;
    for (int i = 0; i < ${TAPS}; i++) {
      heading = mat2(${TURN.map(float).join(', ')}) * heading;
      vec3 to = positionAt(vUv + heading * reach * (float(i) + start) / ${float(TAPS)}) - here;
      float squared = dot(to, to);
      float near = max(1.0 - squared / ${float(RADIUS * RADIUS)}, 0.0);
      closed += near * near * max(dot(to, normal) - 0.02 - 0.0015 / closeness, 0.0) / (squared + 0.01) * ${float(RADIUS)};
    }
    float open = 1.0 / (1.0 + ${float(STRENGTH / TAPS)} * closed);
    float fogged = fogDensity / closeness;
    gl_FragColor.r = mix(1.0, open, exp(-fogged * fogged) * smoothstep(1.0, 1.5, closeness * ${float(LIMIT)}));
  }
`;

const BLUR = /* glsl */ `
  uniform sampler2D source;
  uniform vec2 texel;
  varying vec2 vUv;

  void main() {
    float here = texture2D(source, vUv).g;
    vec2 sum = vec2(0.0);
    for (int y = 0; y < 4; y++) {
      for (int x = 0; x < 4; x++) {
        vec2 tap = texture2D(source, vUv + (vec2(x, y) - 1.5) * texel).rg;
        float same = max(1.0 - abs(tap.g / here - 1.0) * 12.0, 0.001);
        sum += vec2(tap.r, 1.0) * same;
      }
    }
    gl_FragColor = vec4(vec3(sum.x / sum.y), 1.0);
  }
`;

/** Soft contact shadows wherever surfaces meet, for scenes lit by an overcast sky. */
export function createAmbientOcclusion(pass, sceneTarget, view) {
  const options = { depthBuffer: false };
  const gathered = new THREE.WebGLRenderTarget(1, 1, { ...options, type: THREE.HalfFloatType, format: THREE.RGFormat });
  const blurred = new THREE.WebGLRenderTarget(1, 1, options);
  const texel = { value: new THREE.Vector2() };
  const gather = pass.material({
    name: 'occlusion gather',
    fragmentShader: GATHER,
    uniforms: {
      depth: { value: sceneTarget.depthTexture },
      texel,
      inverseRange: { value: view.inverseRange },
      lens: { value: view.lens },
      fogDensity: { value: 0 },
    },
  });
  const blur = pass.material({
    name: 'occlusion blur',
    fragmentShader: BLUR,
    uniforms: { source: { value: gathered.texture }, texel },
  });

  return {
    texture: blurred.texture,
    setSize(width, height) {
      for (const target of [gathered, blurred]) target.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
      texel.value.set(1 / gathered.width, 1 / gathered.height);
    },
    render({ fogDensity }) {
      gather.uniforms.fogDensity.value = fogDensity;
      pass.render(gather, gathered);
      pass.render(blur, blurred);
    },
  };
}
