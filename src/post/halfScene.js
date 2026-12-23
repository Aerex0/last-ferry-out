import * as THREE from 'three';
import { READ_MASK } from './emissiveMask.js';
import { float } from './glslNumber.js';

/** Longest streak, for a camera heading straight on as a share of the distance to the centre of the picture. */
export const REACH = 0.03;
/** Metres from which on things pass too slowly to streak, and metres at which they streak fully. */
const STREAKS = { none: 24, full: 11 };

/**
 * Reads the full-size picture once for every pass that works on a smaller one.
 *
 * color.a is the streak length as a share of REACH: what the camera covers while the shutter is open, divided by the
 * distance. Only near things at the left and right rim have one, so that the road, the car and the city stay crisp.
 *
 * glow holds the light sources only. Anything far brighter than the sky or a sunlit wall is one (flames, sparks, the
 * sun and its glints); the light a surface emits itself lowers that bar. On the car nothing but its lamps counts, or
 * the sun on its paint would wash it out.
 */
const HALVE = /* glsl */ `
  layout(location = 0) out vec4 color;
  layout(location = 1) out vec4 glow;

  uniform sampler2D scene;
  uniform sampler2D depth;
  uniform vec2 inverseRange;
  uniform vec4 car;
  uniform float travel;
  uniform float strength;
  in vec2 vUv;

  const float BAR = 2.6;
  const float LAMP_BAR = 0.5;
  const float EASE = 1.5;
  const float KNEE = 0.7;
  const float SOFT_LIMIT = 3.0;
  ${READ_MASK}

  void main() {
    vec4 light = texture(scene, vUv);
    float peak = max(light.r, max(light.g, light.b));
    if (!(peak < 1000.0)) { light = vec4(0.0); peak = 0.0; }

    float at = texture(depth, vUv).r;
    float own = at < 1.0 ? ownLight(light.a) : 0.0;
    float onCar = 1.0 - smoothstep(0.8, 1.3, length((vUv - car.xy) / car.zw));
    float excess = max(0.0, peak - max(BAR - EASE * own, LAMP_BAR)) * (1.0 - onCar * clamp(1.0 - own, 0.0, 1.0));
    glow = vec4(light.rgb * (strength * excess / ((excess + KNEE) * (1.0 + peak / SOFT_LIMIT))), 1.0);

    float closeness = mix(inverseRange.x, inverseRange.y, at);
    float passing = smoothstep(${float(1 / STREAKS.none)}, ${float(1 / STREAKS.full)}, closeness);
    float rim = smoothstep(0.72, 1.0, abs(vUv.x * 2.0 - 1.0));
    color = vec4(min(light.rgb, vec3(12.0)), min(travel * closeness / ${float(REACH)}, 1.0) * passing * rim);
  }
`;

export function createHalfScene(pass, sceneTarget, view) {
  const target = new THREE.WebGLRenderTarget(1, 1, { count: 2, type: THREE.HalfFloatType, depthBuffer: false });
  const material = pass.material({
    name: 'half scene',
    glslVersion: THREE.GLSL3,
    fragmentShader: HALVE,
    uniforms: {
      scene: { value: sceneTarget.texture },
      depth: { value: sceneTarget.depthTexture },
      inverseRange: { value: view.inverseRange },
      car: { value: view.car },
      travel: { value: 0 },
      strength: { value: 0 },
    },
  });
  const [color, glow] = target.textures;

  return {
    color,
    glow,
    setSize: (width, height) => target.setSize(Math.ceil(width / 2), Math.ceil(height / 2)),
    render(levels) {
      material.uniforms.travel.value = levels.travel;
      material.uniforms.strength.value = levels.glow;
      pass.render(material, target);
    },
  };
}
