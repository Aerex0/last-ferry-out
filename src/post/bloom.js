import * as THREE from 'three';

const LEVELS = 5;
/** Height of the finest level at full HD and beyond, so that halos keep their size at any resolution. */
const FINEST = 270;
/** How much each blurred level passes on to the next finer one, and how far it is stretched sideways. */
const SPREAD = [0, 0.85, 0.6, 0.4, 0.3];
const STRETCH = [1, 1, 1, 1.4, 1.8];

/** The first step down divides every box by its brightness, so that a single hot pixel cannot flash. */
const DOWN = /* glsl */ `
  uniform sampler2D source;
  uniform vec2 texel;
  varying vec2 vUv;

  vec3 take(float x, float y) {
    return texture2D(source, vUv + vec2(x, y) * texel).rgb;
  }

  vec4 box(vec3 a, vec3 b, vec3 c, vec3 d, float share) {
    vec3 mean = (a + b + c + d) * 0.25;
    #ifdef STEADY
      share /= 1.0 + max(mean.r, max(mean.g, mean.b));
    #endif
    return vec4(mean, 1.0) * share;
  }

  void main() {
    vec3 a = take(-2.0, 2.0), b = take(0.0, 2.0), c = take(2.0, 2.0);
    vec3 d = take(-2.0, 0.0), e = take(0.0, 0.0), f = take(2.0, 0.0);
    vec3 g = take(-2.0, -2.0), h = take(0.0, -2.0), i = take(2.0, -2.0);
    vec4 sum = box(take(-1.0, 1.0), take(1.0, 1.0), take(-1.0, -1.0), take(1.0, -1.0), 0.5);
    sum += box(a, b, d, e, 0.125) + box(b, c, e, f, 0.125) + box(d, e, g, h, 0.125) + box(e, f, h, i, 0.125);
    gl_FragColor = vec4(sum.rgb / sum.a, 1.0);
  }
`;

const UP = /* glsl */ `
  uniform sampler2D source;
  uniform vec2 texel;
  uniform float gain;
  varying vec2 vUv;

  vec3 take(float x, float y) {
    return texture2D(source, vUv + vec2(x, y) * texel).rgb;
  }

  void main() {
    vec3 sum = take(-1.0, -1.0) + take(1.0, -1.0) + take(-1.0, 1.0) + take(1.0, 1.0);
    sum = sum * 2.0 + take(-2.0, 0.0) + take(2.0, 0.0) + take(0.0, -2.0) + take(0.0, 2.0);
    gl_FragColor = vec4(sum / 12.0 * gain, 1.0);
  }
`;

/** Blurs the light sources down a chain of ever smaller pictures and adds it back up: tight core, wide halo. */
export function createBloom(pass, glow) {
  const targets = Array.from(
    { length: LEVELS },
    () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }),
  );
  const uniforms = () => ({ source: { value: null }, texel: { value: new THREE.Vector2() } });
  const first = pass.material({ name: 'bloom first', fragmentShader: DOWN, uniforms: uniforms(), defines: { STEADY: 1 } });
  const down = pass.material({ name: 'bloom down', fragmentShader: DOWN, uniforms: uniforms() });
  const up = pass.material({
    name: 'bloom up',
    fragmentShader: UP,
    uniforms: { ...uniforms(), gain: { value: 1 } },
    ...pass.additive,
  });

  const draw = (material, texture, target, stretch = 1) => {
    material.uniforms.source.value = texture;
    material.uniforms.texel.value.set(stretch / texture.image.width, 1 / texture.image.height);
    pass.render(material, target);
  };

  return {
    target: targets[0],
    setSize(width, height) {
      const finest = Math.min(FINEST, height / 4);
      targets.forEach((target, i) => {
        const rows = finest / 2 ** i;
        target.setSize(Math.ceil((rows * width) / height), Math.ceil(rows));
      });
    },
    render() {
      draw(first, glow, targets[0]);
      for (let i = 1; i < LEVELS; i++) draw(down, targets[i - 1].texture, targets[i]);
      for (let i = LEVELS - 1; i > 0; i--) {
        up.uniforms.gain.value = SPREAD[i];
        draw(up, targets[i].texture, targets[i - 1], STRETCH[i]);
      }
    },
  };
}
