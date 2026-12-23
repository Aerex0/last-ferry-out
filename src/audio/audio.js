import { MASTER_LEVEL } from './mixer.js';
import { createSoundscape } from './soundscape.js';

const EFFECT_EVENTS = ['impact', 'debrisLand', 'nearMiss', 'land', 'boost', 'checkpoint', 'splash'];

export function createAudio(ctx) {
  let audio = null;
  let soundscape = null;
  let muted = false;

  for (const name of EFFECT_EVENTS) {
    ctx.events.on(name, (payload) => {
      if (audio?.state === 'running') soundscape.effects[name](payload);
    });
  }

  window.addEventListener('keydown', (event) => {
    if (event.code !== 'KeyM' || event.repeat || event.ctrlKey || event.metaKey) return;
    muted = !muted;
    soundscape?.mixer.master.gain.setTargetAtTime(muted ? 0 : MASTER_LEVEL, audio.currentTime, 0.05);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) audio?.suspend();
    else audio?.resume();
  });

  return {
    unlock() {
      if (!audio) {
        const Context = window.AudioContext ?? window.webkitAudioContext;
        if (!Context) return;
        audio = new Context({ latencyHint: 'interactive' });
        soundscape = createSoundscape(audio);
        if (muted) soundscape.mixer.master.gain.value = 0;
      }
      audio.resume();
    },
    update(dt, player, run, atmosphere) {
      if (audio?.state === 'running') soundscape.update(player, run, atmosphere);
    },
  };
}
