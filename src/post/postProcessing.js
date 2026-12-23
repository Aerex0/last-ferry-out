import * as THREE from 'three';
import { CAR } from '../config.js';
import { clamp, damp, smoothstep } from '../core/math.js';
import { createBloom } from './bloom.js';
import { FINAL_SHADER } from './finalShader.js';
import { createFullscreenPass } from './fullscreen.js';

const MAX_BLUR = 0.055;
const BLOOM_SCALE = 0.55;

export function createPostProcessing(ctx) {
  const { renderer, scene, camera, quality, events } = ctx;
  renderer.toneMapping = THREE.NoToneMapping;

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const pass = createFullscreenPass(renderer);
  const bloom = createBloom(pass);
  const uniforms = {
    scene: { value: target.texture },
    bloom: { value: bloom.texture },
    texel: { value: new THREE.Vector2() },
    bloomStrength: { value: 0 },
    blur: { value: 0 },
    aberration: { value: 0 },
    danger: { value: 0 },
    time: { value: 0 },
    tint: { value: new THREE.Vector3(1, 1, 1) },
    saturation: { value: 1 },
    contrast: { value: 1 },
  };
  const final = pass.material(FINAL_SHADER, uniforms);

  let impact = 0;
  let boost = 0;
  let presented = false;
  events.on('impact', ({ heavy }) => (impact = heavy ? 1 : 0.45));

  const animate = (dt, player, run, atmosphere) => {
    const running = run.phase === 'running';
    const speed = running ? smoothstep(CAR.cruiseSpeed * 0.55, CAR.boostSpeed, player.speed) : 0;
    boost = damp(boost, running && player.boosting ? 1 : 0, 6, dt);
    impact = damp(impact, 0, 4, dt);
    uniforms.blur.value = MAX_BLUR * clamp(speed * speed * 0.75 + boost * 0.4, 0, 1);
    uniforms.aberration.value = speed * 0.003 + boost * 0.006 + impact * 0.016;
    uniforms.danger.value = running ? run.wave.proximity : 0;
    uniforms.time.value = (uniforms.time.value + dt) % 100;
    uniforms.tint.value.fromArray(atmosphere.gradeTint);
    uniforms.saturation.value = atmosphere.gradeSaturation;
    uniforms.contrast.value = atmosphere.gradeContrast;
  };

  return {
    setSize(width, height) {
      const ratio = quality.settings.pixelRatio;
      if (ratio !== renderer.getPixelRatio()) renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      const pixelsWide = Math.max(1, Math.floor(width * ratio));
      const pixelsHigh = Math.max(1, Math.floor(height * ratio));
      target.setSize(pixelsWide, pixelsHigh);
      bloom.setSize(pixelsWide, pixelsHigh);
      uniforms.texel.value.set(1 / pixelsWide, 1 / pixelsHigh);
    },
    render(dt, player, run, atmosphere) {
      animate(dt, player, run, atmosphere);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      const glow = quality.settings.bloom ? atmosphere.bloom * BLOOM_SCALE : 0;
      uniforms.bloomStrength.value = glow;
      if (glow > 0) bloom.render(renderer, target);
      pass.render(final, null);
      if (!presented) {
        presented = true;
        document.documentElement.classList.add('ready');
      }
    },
  };
}
