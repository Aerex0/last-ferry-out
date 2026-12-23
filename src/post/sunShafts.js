import * as THREE from 'three';
import { SPREAD_NOISE } from './shaderNoise.js';

/** How much open sky near the sun lies between a pixel and the sun. */
const GATHER = /* glsl */ `
  uniform sampler2D depth;
  uniform vec2 sun;
  uniform float aspect;
  uniform float frame;
  varying vec2 vUv;

  const int TAPS = 10;
  ${SPREAD_NOISE}

  void main() {
    vec2 ray = (sun - vUv) / float(TAPS);
    vec2 at = vUv + ray * spreadNoise(gl_FragCoord.xy + frame * 5.588238);
    float light = 0.0;
    for (int i = 0; i < TAPS; i++) {
      vec2 toSun = (at - sun) * vec2(aspect, 1.0);
      light += step(1.0, texture2D(depth, at).r) * max(0.0, 1.0 - dot(toSun, toSun) * 16.0);
      at += ray;
    }
    gl_FragColor = vec4(light / float(TAPS));
  }
`;

/**
 * Fills the gaps between the taps. Near things get less, having less lit air in front of them; the sky gets least,
 * as it is already drawn with the glow around the sun.
 */
const SMOOTH = /* glsl */ `
  uniform sampler2D source;
  uniform sampler2D depth;
  uniform vec2 inverseRange;
  uniform vec2 sun;
  uniform vec3 color;
  varying vec2 vUv;

  const int TAPS = 6;

  void main() {
    vec2 ray = (sun - vUv) * 0.1 / float(TAPS);
    float light = 0.0;
    for (int i = 0; i < TAPS; i++) light += texture2D(source, vUv + ray * float(i)).r;
    light /= float(TAPS);
    float at = texture2D(depth, vUv).r;
    float litAir = at < 1.0 ? 1.0 / (1.0 + 200.0 * mix(inverseRange.x, inverseRange.y, at)) : 0.2;
    gl_FragColor = vec4(color * light * light * litAir, 1.0);
  }
`;

/** Low sun raking through gaps in the skyline, added on top of the bloom. */
export function createSunShafts(pass, sceneTarget, view) {
  const gathered = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const depth = { value: sceneTarget.depthTexture };
  const sun = { value: view.sun };
  const gather = pass.material({
    name: 'sun gather',
    fragmentShader: GATHER,
    uniforms: { depth, sun, aspect: view.aspect, frame: { value: 0 } },
  });
  const smooth = pass.material({
    name: 'sun smooth',
    fragmentShader: SMOOTH,
    uniforms: {
      source: { value: gathered.texture },
      depth,
      inverseRange: { value: view.inverseRange },
      sun,
      color: { value: new THREE.Vector3() },
    },
    ...pass.additive,
  });

  return {
    setSize: (width, height) => gathered.setSize(Math.max(1, width >> 2), Math.max(1, height >> 2)),
    render(target, { frame, shafts }, { sunColor }) {
      gather.uniforms.frame.value = frame;
      smooth.uniforms.color.value.fromArray(sunColor).multiplyScalar(shafts);
      pass.render(gather, gathered);
      pass.render(smooth, target);
    },
  };
}
