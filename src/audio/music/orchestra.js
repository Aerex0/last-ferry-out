import { createGain } from '../nodes.js';
import { SAMPLED_NOTES } from './palette.js';

const RELEASE = 0.09;
const SLOW_RELEASE = { pad: 0.45 };
const LOOSENESS = 0.12;

const BALANCE = {
  taiko: 0.7, tom: 0.4, snare: 0.32, clack: 0.3, tick: 0.09, anvil: 0.14, crash: 0.3, boom: 0.7, riser: 0.45, fall: 0.7,
  bass: 0.42, strings: 0.36, horns: 0.42, tremolo: 0.16, pad: 0.4, stab: 0.26, pluck: 0.15, bell: 0.2, braam: 0.8,
};

const nearest = (notes, note) =>
  notes.reduce((best, candidate, i) => (Math.abs(candidate - note) < Math.abs(notes[best] - note) ? i : best), 0);

/** Plays the sampled instruments at exact times into any layer. */
export function createOrchestra(audio, sounds) {
  const start = (name, take, destination, time, velocity, rate) => {
    const level = BALANCE[name] * velocity * (1 + LOOSENESS * (Math.random() - 0.5));
    const gain = createGain(audio, level, destination);
    const source = audio.createBufferSource();
    source.buffer = sounds[name][take];
    source.playbackRate.value = rate;
    source.connect(gain);
    source.start(time);
    return { source, gain };
  };
  const anyOf = (count) => Math.floor(Math.random() * count);

  return {
    hit(name, destination, time, velocity) {
      start(name, anyOf(sounds[name].length), destination, time, velocity, 1);
    },
    /** Without `seconds` the note rings out by itself. */
    note(name, destination, time, note, velocity, seconds) {
      const notes = SAMPLED_NOTES[name];
      const takes = sounds[name].length / notes.length;
      const index = nearest(notes, note);
      const rate = 2 ** ((note - notes[index]) / 12);
      const { source, gain } = start(name, index * takes + anyOf(takes), destination, time, velocity, rate);
      if (!seconds) return;
      const release = SLOW_RELEASE[name] ?? RELEASE;
      gain.gain.setTargetAtTime(0, time + seconds, release);
      source.stop(time + seconds + release * 7);
    },
  };
}
