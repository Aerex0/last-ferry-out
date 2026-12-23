import { createFilter, createGain, createGlide, playNoise, playTone } from './synth.js';

const LOOKAHEAD = 0.2;
const STEPS_PER_BAR = 16;
const BASE_TEMPO = 108;
const TEMPO_RANGE = 34;

const CHORDS = [
  [146.83, 174.61, 220],
  [116.54, 146.83, 174.61],
  [98, 116.54, 146.83],
  [110, 138.59, 164.81],
];
const OSTINATO = [0, 2, 1, 2, 0, 2, 1, 2];
const DRUM_HITS = new Set([0, 6, 10]);
const DRIVING_HITS = new Set([3, 8, 13, 14]);

/** Tense orchestral loop; higher intensity adds layers and speeds it up. */
export function createMusic(audio, mixer) {
  const output = createGain(audio, 0, mixer.music);
  const strings = createFilter(audio, 'lowpass', 1100, 0.8);
  strings.connect(output);
  const volume = createGlide(audio, output.gain, 0.4);
  const brightness = createGlide(audio, strings.frequency, 0.4);

  let intensity = 0;
  let step = 0;
  let nextTime = 0;

  const note = (shape) => playTone(audio, strings, shape);
  const drum = (time, peak) => {
    playTone(audio, output, { time, type: 'sine', from: 130, to: 46, peak, decay: 0.32 });
    playNoise(audio, output, mixer.noise, {
      time,
      filter: 'lowpass',
      from: 700,
      to: 100,
      peak: peak * 0.5,
      decay: 0.16,
    });
  };

  const playStrings = (time, chord, beat, length) => {
    if (beat % 2) return;
    const pitch = chord[OSTINATO[(beat / 2) % OSTINATO.length]];
    note({ time, type: 'sawtooth', from: pitch, peak: 0.12, attack: 0.012, decay: length * 1.6 });
    note({ time, type: 'sawtooth', from: pitch * 1.006, peak: 0.09, attack: 0.012, decay: length * 1.6 });
  };

  const playPad = (time, chord, length) => {
    for (const pitch of chord) {
      note({
        time,
        type: 'sawtooth',
        from: pitch * 4.01,
        peak: 0.028 * intensity,
        attack: length * 6,
        decay: length * 10,
      });
    }
  };

  const playStep = (time, length) => {
    const beat = step % STEPS_PER_BAR;
    const chord = CHORDS[Math.floor(step / STEPS_PER_BAR) % CHORDS.length];
    playStrings(time, chord, beat, length);
    if (beat % 4 === 0) {
      playTone(audio, output, { time, type: 'triangle', from: chord[0] / 2, peak: 0.34, decay: length * 3 });
    }
    if (DRUM_HITS.has(beat)) drum(time, beat === 0 ? 0.5 : 0.3);
    if (intensity > 0.3 && beat === 0) playPad(time, chord, length);
    if (intensity > 0.5) {
      const peak = beat % 4 === 2 ? 0.09 : 0.045;
      playNoise(audio, output, mixer.noise, { time, filter: 'highpass', from: 7000, peak, decay: 0.04 });
    }
    if (intensity > 0.65 && DRIVING_HITS.has(beat)) drum(time, 0.3);
    if (intensity > 0.8 && beat % 8 === 0) {
      for (const pitch of chord)
        note({ time, type: 'square', from: pitch * 2, peak: 0.07, attack: 0.04, decay: length * 4 });
    }
  };

  return {
    /** level is the bus volume, tension 0..1 picks the layers. */
    update(level, tension, horizon = audio.currentTime + LOOKAHEAD) {
      intensity = tension;
      volume(level);
      brightness(900 + tension * 2600);
      if (nextTime < audio.currentTime) nextTime = audio.currentTime + 0.02;
      const length = 60 / (BASE_TEMPO + tension * TEMPO_RANGE) / 4;
      while (nextTime < horizon) {
        playStep(nextTime, length);
        nextTime += length;
        step++;
      }
    },
  };
}
