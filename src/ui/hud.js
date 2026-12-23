import { createBanner } from './banner.js';
import { createElement, onChange } from './dom.js';
import { createMinimap } from './minimap.js';
import { createSpeedometer } from './speedometer.js';

export function createHud(root, ctx) {
  const element = createElement('<div class="hud" hidden></div>');
  const banner = createBanner(ctx.events);
  const minimap = createMinimap(ctx.track);
  const speedometer = createSpeedometer();
  element.append(banner.element, minimap.element, speedometer.element);
  root.append(element);

  const setHidden = onChange((hidden) => (element.hidden = hidden));

  return {
    update(dt, player, run, blips) {
      setHidden(run.phase === 'title');
      if (run.phase === 'title') return;
      banner.update(player, run);
      minimap.update(dt, player, run, blips);
      speedometer.update(player);
    },
  };
}
