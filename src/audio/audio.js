import { createSoundBank } from './soundBank.js';
import { createSoundscape } from './soundscape.js';

const SAMPLE_RATE = 48000;
const EVENTS = ['gear', 'boost', 'checkpoint', 'impact', 'debrisLand', 'nearMiss', 'land', 'splash', 'arrive'];
const GESTURES = ['pointerup', 'keydown'];
const FADE_MILLISECONDS = 500;

export function createAudio({ events }) {
  let bank = null;
  let audio = null;
  let soundscape = null;
  let settings = null;
  let failed = false;

  /** The game must go on whatever happens in here: the first error only switches the sound off. */
  const guarded = (action) => (...inputs) => {
    if (failed) return;
    try {
      action(...inputs);
    } catch (error) {
      failed = true;
      audio?.close();
      console.error('Sound is off because of an error.', error);
    }
  };

  /** The sounds are rendered before the context exists; should it run at another rate after all, they are redone. */
  const open = () => {
    audio = new AudioContext({ latencyHint: 'interactive', sampleRate: SAMPLE_RATE });
    if (audio.sampleRate !== SAMPLE_RATE) bank = createSoundBank(audio.sampleRate);
    soundscape = createSoundscape(audio, bank);
    if (settings) soundscape.applySettings(0, settings);
  };

  /** Browsers only let sound start from a gesture. */
  const unlock = guarded(() => {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    if (!audio) open();
    if (audio.state !== 'running') audio.resume();
  });

  const isPlaying = () => audio?.state === 'running';

  const rest = guarded(() => document.hidden && audio.suspend());
  /** A hidden tab fades out before its context rests; cut off at once it would click, here and on the way back. */
  const followVisibility = guarded(() => {
    if (!audio) return;
    if (document.hidden) {
      soundscape.hush(audio.currentTime);
      setTimeout(rest, FADE_MILLISECONDS);
    } else {
      audio.resume();
    }
  });

  guarded(() => (bank = createSoundBank(SAMPLE_RATE)))();
  for (const type of GESTURES) window.addEventListener(type, unlock);
  document.addEventListener('visibilitychange', followVisibility);
  events.on(
    'settings',
    guarded((next) => {
      settings = next;
      soundscape?.applySettings(audio.currentTime, settings);
    }),
  );
  for (const name of EVENTS) {
    events.on(name, guarded((payload) => isPlaying() && soundscape.handle(name, audio.currentTime, payload)));
  }

  return {
    unlock,
    /** Does nothing until the first gesture has let the context start. */
    update: guarded((dt, player, run, atmosphere) => {
      if (isPlaying()) soundscape.update(audio.currentTime, player, run, atmosphere);
    }),
  };
}
