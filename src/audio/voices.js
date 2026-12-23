import { createFilter, createGain } from './nodes.js';

const OPEN = 20000;
const STEAL_SECONDS = 0.015;

/** Decides which of a fixed number of voices plays next. */
export function createVoicePool(size) {
  const voices = Array.from({ length: size }, () => ({ until: 0, priority: 0 }));

  const isBetter = (a, b, now) => {
    const freeA = a.until <= now;
    const freeB = b.until <= now;
    if (freeA !== freeB) return freeA;
    if (!freeA && a.priority !== b.priority) return a.priority < b.priority;
    return a.until < b.until;
  };

  return {
    /** Index of a free voice, or of the least important busy one; -1 when all of them matter more. */
    claim(now, seconds, priority) {
      let index = 0;
      for (let i = 1; i < size; i++) if (isBetter(voices[i], voices[index], now)) index = i;
      const voice = voices[index];
      const busy = voice.until > now;
      if (busy && voice.priority > priority) return { index: -1, busy };
      voice.until = now + seconds;
      voice.priority = priority;
      return { index, busy };
    },
  };
}

/** A fixed set of channel strips for one-shot sounds; when all are busy the least important one gives way. */
export function createVoices(audio, destination, size) {
  const pool = createVoicePool(size);
  const strips = Array.from({ length: size }, () => {
    const panner = audio.createStereoPanner();
    panner.connect(destination);
    const gain = createGain(audio, 0, panner);
    return { panner, gain, filter: createFilter(audio, 'lowpass', OPEN, 0.5, gain), source: null };
  });

  return {
    play(now, buffer, { level, rate = 1, pan = 0, cutoff = OPEN, priority = 1 }) {
      const { index, busy } = pool.claim(now, buffer.duration / rate, priority);
      if (index < 0) return;
      const strip = strips[index];
      let start = now;
      if (busy) {
        start += STEAL_SECONDS;
        strip.gain.gain.setTargetAtTime(0, now, STEAL_SECONDS / 5);
        strip.source.stop(start);
      }
      strip.gain.gain.setValueAtTime(level, start);
      strip.panner.pan.setValueAtTime(pan, start);
      strip.filter.frequency.setValueAtTime(Math.min(cutoff, OPEN), start);
      strip.source = audio.createBufferSource();
      strip.source.buffer = buffer;
      strip.source.playbackRate.value = rate;
      strip.source.connect(strip.filter);
      strip.source.start(start);
    },
  };
}

/** Picks takes at random but never the same one twice in a row. */
export function createShuffle() {
  const last = new Map();
  return (takes) => {
    if (takes.length === 1) return takes[0];
    const previous = last.get(takes) ?? 0;
    const index = (previous + 1 + Math.floor(Math.random() * (takes.length - 1))) % takes.length;
    last.set(takes, index);
    return takes[index];
  };
}
