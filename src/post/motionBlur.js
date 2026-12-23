import * as THREE from 'three';
import { float } from './glslNumber.js';
import { REACH } from './halfScene.js';
import { SPREAD_NOISE } from './shaderNoise.js';

const STEPS = 6;

/** The path a still object takes over the picture while the shutter is open, for the longest streak there is. */
const PATH = /* glsl */ `
  uniform vec3 heading;

  vec2 longestPath(vec2 uv) {
    return ((uv - 0.5) * heading.z - heading.xy) * ${float(REACH)};
  }
`;

/** A few dithered steps along that path; alpha is the share of them that streak over this pixel. */
const STREAK = /* glsl */ `
  uniform sampler2D source;
  uniform float frame;
  varying vec2 vUv;
  ${PATH}
  ${SPREAD_NOISE}

  void main() {
    vec4 here = texture2D(source, vUv);
    vec2 path = longestPath(vUv);
    float start = spreadNoise(gl_FragCoord.xy + frame * 5.588238);
    vec4 sum = vec4(0.0);
    for (int i = 0; i < ${STEPS}; i++) {
      float along = (float(i) + start) / ${float(STEPS)} - 0.5;
      vec4 tap = texture2D(source, vUv + path * along);
      float reaches = clamp((max(here.a, tap.a) - abs(along) * 2.0) * ${float(STEPS / 2)} + 0.5, 0.0, 1.0);
      sum += vec4(mix(here.rgb, tap.rgb, reaches), reaches);
    }
    gl_FragColor = sum / ${float(STEPS)};
  }
`;

/** Evens out colour and share between those steps, which hides the dither. Tiny streaks are left to the sharp picture. */
const FILL = /* glsl */ `
  uniform sampler2D source;
  varying vec2 vUv;
  ${PATH}

  void main() {
    vec4 here = texture2D(source, vUv);
    vec2 gap = longestPath(vUv) / ${float(STEPS)};
    vec4 sum = vec4(here.rgb, 1.0) * (here.a + 0.001);
    for (int i = 0; i < 4; i++) {
      vec4 tap = texture2D(source, vUv + gap * (float(i) - 1.5) * 0.53);
      sum += vec4(tap.rgb, 1.0) * tap.a;
    }
    gl_FragColor = vec4(sum.rgb / sum.a, clamp(sum.a * 0.8 - 0.3, 0.0, 1.0));
  }
`;

/** Streaks what rushes past the camera, along the camera's real movement and by its real distance. */
export function createMotionBlur(pass, halfScene, view) {
  const createTarget = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  const streaked = createTarget();
  const filled = createTarget();
  const heading = { value: view.heading };
  const streak = pass.material({
    name: 'motion streak',
    fragmentShader: STREAK,
    uniforms: { source: { value: halfScene.color }, heading, frame: { value: 0 } },
  });
  const fill = pass.material({
    name: 'motion fill',
    fragmentShader: FILL,
    uniforms: { source: { value: streaked.texture }, heading },
  });

  return {
    texture: filled.texture,
    setSize(width, height) {
      for (const target of [streaked, filled]) target.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
    },
    render({ frame }) {
      streak.uniforms.frame.value = frame;
      pass.render(streak, streaked);
      pass.render(fill, filled);
    },
  };
}
