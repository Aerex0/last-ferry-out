import * as THREE from 'three';
import { createAmbientOcclusion } from './ambientOcclusion.js';
import { createBloom } from './bloom.js';
import { createComposite } from './composite.js';
import { createDisplay } from './display.js';
import { createEffectLevels } from './effectLevels.js';
import { installEmissiveMask } from './emissiveMask.js';
import { createFullscreenPass } from './fullscreen.js';
import { createHalfScene } from './halfScene.js';
import { createMotionBlur } from './motionBlur.js';
import { pictureSize } from './resolution.js';
import { createScreenView } from './screenView.js';
import { createSunShafts } from './sunShafts.js';

/** High smooths edges with real samples and shades contacts, medium filters the edges, low keeps only the essentials. */
const DETAIL = {
  high: { samples: 4, supersampling: 1.25, without: {} },
  medium: { samples: 0, supersampling: 1, without: { contact: 0 } },
  low: { samples: 0, supersampling: 1, without: { contact: 0, travel: 0, fringe: 0, shafts: 0, haze: 0, rain: 0 } },
};

/** Scene, then: half-size copy, streaks, bloom, sun shafts, contact shading, one composite, and the canvas. */
export function createPostProcessing(ctx) {
  const { renderer, scene, camera, quality } = ctx;
  renderer.toneMapping = THREE.NoToneMapping;
  installEmissiveMask();

  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthTexture: new THREE.DepthTexture(1, 1),
  });
  const pass = createFullscreenPass(renderer);
  const view = createScreenView(ctx);
  const effects = createEffectLevels(ctx);
  const halfScene = createHalfScene(pass, target, view);
  const motionBlur = createMotionBlur(pass, halfScene, view);
  const bloom = createBloom(pass, halfScene.glow);
  const sunShafts = createSunShafts(pass, target, view);
  const occlusion = createAmbientOcclusion(pass, target, view);
  const composite = createComposite(pass, target, {
    streaks: motionBlur.texture,
    light: bloom.target.texture,
    openness: occlusion.texture,
    view,
  });
  const display = createDisplay(pass);
  let detail = DETAIL.medium;
  let presented = false;

  const setSamples = (samples) => {
    if (target.samples === samples) return;
    target.samples = samples;
    target.dispose();
  };

  const levelsFor = (player, run, atmosphere) => {
    const levels = effects.update(performance.now(), player, run, atmosphere);
    if (!quality.settings.bloom) levels.glow = 0;
    levels.shafts *= levels.glow > 0 ? view.sunInView : 0;
    return Object.assign(levels, detail.without);
  };

  return {
    setSize(width, height) {
      detail = DETAIL[quality.level] ?? DETAIL.medium;
      const size = pictureSize(width, height, {
        pixelRatio: quality.settings.pixelRatio,
        supersampling: detail.supersampling,
        deviceRatio: window.devicePixelRatio || 1,
      });
      renderer.setDrawingBufferSize(size.canvasWidth, size.canvasHeight, 1);
      setSamples(detail.samples);
      target.setSize(size.width, size.height);
      for (const stage of [halfScene, motionBlur, bloom, sunShafts, occlusion]) stage.setSize(size.width, size.height);
      display.setSize(size.width, size.height, { multisampled: detail.samples > 0, quick: detail === DETAIL.low });
    },

    /** The first frame draws every pass, so that no shader is compiled during play. */
    render(dt, player, run, atmosphere) {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      view.update(player, atmosphere);
      const levels = levelsFor(player, run, atmosphere);
      const everything = !presented;

      if (everything || levels.travel > 0 || levels.glow > 0) halfScene.render(levels);
      if (everything || levels.travel > 0) motionBlur.render(levels);
      if (everything || levels.glow > 0) bloom.render();
      if (everything || levels.shafts > 0) sunShafts.render(bloom.target, levels, atmosphere);
      if (everything || levels.contact > 0) occlusion.render(atmosphere);
      composite.render(display.image, levels, atmosphere, everything);
      display.render(levels.frame, everything);
      if (everything) {
        presented = true;
        document.documentElement.classList.add('ready');
      }
    },
  };
}
