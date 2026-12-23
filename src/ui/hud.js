import { createBanner } from './banner.js';
import { createElement, onChange } from './dom.js';
import { createMinimap } from './minimap.js';
import { createSpeedometer } from './speedometer.js';
import { createWaveWarning } from './waveWarning.js';

export function createHud(root, ctx) {
  const element = createElement('<div class="hud" hidden></div>');
  const banner = createBanner(ctx.events);
  const warning = createWaveWarning();
  const minimap = createMinimap(ctx.track);
  const speedometer = createSpeedometer();
  element.append(banner.element, warning.element, minimap.element, speedometer.element);
  root.append(element);

  const setHidden = onChange((hidden) => (element.hidden = hidden));

  return {
    update(dt, view, run, blips) {
      setHidden(run.phase === 'title');
      if (run.phase === 'title') return;
      banner.update(view, run);
      warning.update(run);
      minimap.update(dt, view, run, blips);
      speedometer.update(view);
    },
  };
}
