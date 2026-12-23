import * as THREE from 'three';

const LEVELS = 5;

const DOWN = /* glsl */ `
  uniform sampler2D source;
  uniform vec2 texel;
  uniform float threshold;
  varying vec2 vUv;

  vec3 take(vec2 offset) {
    vec3 color = min(texture2D(source, vUv + offset * texel).rgb, vec3(40.0));
    float peak = max(color.r, max(color.g, color.b));
    if (threshold > 0.0) color *= max(peak - threshold, 0.0) / max(peak, 0.0001) / (1.0 + peak * 0.15);
    return color;
  }

  void main() {
    vec3 sum = take(vec2(0.0)) * 4.0;
    sum += take(vec2(-1.0, -1.0)) + take(vec2(1.0, -1.0)) + take(vec2(-1.0, 1.0)) + take(vec2(1.0, 1.0));
    gl_FragColor = vec4(sum / 8.0, 1.0);
  }
`;

const UP = /* glsl */ `
  uniform sampler2D source;
  uniform vec2 texel;
  varying vec2 vUv;

  vec3 take(float x, float y) {
    return texture2D(source, vUv + vec2(x, y) * texel).rgb;
  }

  void main() {
    vec3 sum = take(-1.0, -1.0) + take(1.0, -1.0) + take(-1.0, 1.0) + take(1.0, 1.0);
    sum = sum * 2.0 + take(-2.0, 0.0) + take(2.0, 0.0) + take(0.0, -2.0) + take(0.0, 2.0);
    gl_FragColor = vec4(sum / 12.0, 1.0);
  }
`;

/** Dual-filter bloom: a half-resolution mip chain blurred down and added back up. */
export function createBloom(pass) {
  const targets = Array.from(
    { length: LEVELS },
    () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }),
  );
  const uniforms = () => ({ source: { value: null }, texel: { value: new THREE.Vector2() } });
  const down = pass.material(DOWN, { ...uniforms(), threshold: { value: 0 } });
  const up = pass.material(UP, uniforms(), { blending: THREE.AdditiveBlending, transparent: true });

  const draw = (material, source, target) => {
    material.uniforms.source.value = source.texture;
    material.uniforms.texel.value.set(1 / source.width, 1 / source.height);
    pass.render(material, target);
  };

  return {
    texture: targets[0].texture,
    setSize(width, height) {
      targets.forEach((target, i) => target.setSize(Math.max(1, width >> (i + 1)), Math.max(1, height >> (i + 1))));
    },
    render(renderer, scene) {
      down.uniforms.threshold.value = 0.95;
      draw(down, scene, targets[0]);
      down.uniforms.threshold.value = 0;
      for (let i = 1; i < LEVELS; i++) draw(down, targets[i - 1], targets[i]);
      renderer.autoClear = false;
      for (let i = LEVELS - 1; i > 0; i--) draw(up, targets[i], targets[i - 1]);
      renderer.autoClear = true;
    },
  };
}
