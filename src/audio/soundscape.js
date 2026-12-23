import { createAmbience } from './ambience.js';
import { createEffects } from './effects.js';
import { createEngine } from './engine.js';
import { createMixer } from './mixer.js';
import { createMusic } from './music.js';

/** The whole sound graph on any BaseAudioContext, live or offline. */
export function createSoundscape(audio) {
  const mixer = createMixer(audio);
  const engine = createEngine(audio, mixer);
  const ambience = createAmbience(audio, mixer);
  const music = createMusic(audio, mixer);

  return {
    mixer,
    effects: createEffects(audio, mixer),
    update(player, run, atmosphere, horizon) {
      const running = run.phase === 'running';
      const proximity = running ? run.wave.proximity : 0;
      if (running) {
        engine.update(player, 1);
        ambience.update(player, proximity, atmosphere);
      } else {
        engine.update(player, run.phase === 'title' ? 0.4 : 0.2);
        ambience.silence();
      }
      music.update(running ? 0.7 + proximity * 0.3 : 0.35, proximity, horizon);
    },
  };
}
