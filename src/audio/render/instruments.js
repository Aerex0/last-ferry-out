import {
  sampleRate,
  apply,
  createFilter,
  createNoise,
  gaussian,
  normaliseLevel,
  normalisePeak,
  saturate,
  toSamples,
  trimTail,
} from './dsp.js';
import { addReverb } from './reverb.js';

const PEAK = 0.8;
const HALL = { seconds: 1.6, level: 0.45, size: 1.3, damping: 3800 };
const CONTROL_INTERVAL = 32;

/**
 * players, detune (cents), stagger (seconds between first and last player), attack, hold, release (time constant),
 * dark and bright (filter range in Hz that follows loudness), breath (bow or air noise), body ([Hz, decibels] peaks).
 */
const SECTIONS = {
  strings: {
    seconds: 0.55, players: 8, detune: 8, stagger: 0.014, attack: 0.012, hold: 0.045, release: 0.075,
    dark: 700, bright: 6000, breath: 0.16, lowest: 160, drive: 1.2, body: [[290, 3], [1250, 3], [2900, 4]],
    hall: { ...HALL, seconds: 1.1, level: 0.35 },
  },
  tremolo: {
    seconds: 2.6, players: 10, detune: 11, stagger: 0.03, attack: 0.09, hold: 1.55, release: 0.22,
    dark: 1500, bright: 7500, breath: 0.12, lowest: 380, drive: 1, shiver: 0.75, body: [[1100, 2], [3100, 4]],
    hall: HALL,
  },
  horns: {
    seconds: 3.4, players: 6, detune: 6, stagger: 0.03, attack: 0.085, hold: 2.4, release: 0.3,
    dark: 260, bright: 2100, breath: 0.03, lowest: 90, drive: 1.8, vibrato: 0.0035, body: [[480, 4], [1100, 2]],
    hall: { ...HALL, seconds: 2, level: 0.5 },
  },
  pad: {
    seconds: 5.4, players: 7, detune: 9, stagger: 0.25, attack: 1.1, hold: 4.3, release: 0.4,
    dark: 220, bright: 1250, breath: 0.05, lowest: 70, drive: 1, vibrato: 0.003, body: [[420, 3], [820, 2]],
    hall: { ...HALL, seconds: 2.4, level: 0.6 },
  },
  stab: {
    seconds: 0.7, players: 7, detune: 9, stagger: 0.008, attack: 0.016, hold: 0.11, release: 0.09,
    dark: 220, bright: 4600, breath: 0.05, lowest: 80, drive: 2.6, body: [[420, 3], [1300, 4]],
    hall: { ...HALL, seconds: 1.3, level: 0.4 },
  },
  braam: {
    seconds: 3.2, players: 12, detune: 14, stagger: 0.02, attack: 0.05, hold: 0.7, release: 0.75,
    dark: 90, bright: 2400, breath: 0.03, lowest: 28, drive: 3.5, chord: [0, 7, 12], body: [[180, 4], [700, 3]],
    hall: { ...HALL, seconds: 2.4, level: 0.4 },
  },
};

const toHertz = (note) => 440 * 2 ** ((note - 69) / 12);

/** Sawtooth with rounded corners, so high notes stay free of false tones. */
function createSaw(startPhase) {
  let phase = startPhase;
  return (hertz) => {
    const step = hertz / sampleRate;
    phase += step;
    if (phase >= 1) phase -= 1;
    const value = 2 * phase - 1;
    if (phase < step) return value + (phase / step - 1) ** 2;
    if (phase > 1 - step) return value - ((phase - 1) / step + 1) ** 2;
    return value;
  };
}

/** Attack, hold and exponential release, one value per sample. */
function createEnvelope(length, { attack, hold, release }) {
  const data = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const time = i / sampleRate;
    const rise = Math.sin((Math.PI / 2) * Math.min(1, time / attack)) ** 2;
    data[i] = rise * Math.exp(-Math.max(0, time - hold) / release);
  }
  return data;
}

function addPlayer(channels, hertz, place, { stagger, vibrato = 0, shiver = 0 }, random) {
  const saw = createSaw(random());
  const start = toSamples(stagger * random());
  const left = Math.cos((place * Math.PI) / 2);
  const right = Math.sin((place * Math.PI) / 2);
  const vibratoPace = (2 * Math.PI * (4.8 + 1.2 * random())) / sampleRate;
  const shiverPace = (2 * Math.PI * (11 + 3 * random())) / sampleRate;
  const offset = 2 * Math.PI * random();
  let bend = 1;
  let level = 1;
  for (let i = start; i < channels[0].length; i++) {
    if (i % CONTROL_INTERVAL === 0) {
      bend = 1 + vibrato * Math.min(1, (i - start) / sampleRate) * Math.sin(vibratoPace * i + offset);
      level = 1 - shiver * (0.5 + 0.5 * Math.sin(shiverPace * i + offset));
    }
    const value = saw(hertz * bend) * level;
    channels[0][i] += left * value;
    channels[1][i] += right * value;
  }
}

/** Loud notes are bright notes: the filter opens with the envelope. */
function shapeTone(data, envelope, { dark, bright, lowest, drive, body }) {
  const filter = createFilter('lowpass', dark, 0.8);
  apply(data, (x, i) => {
    if (i % CONTROL_INTERVAL === 0) filter.tune(dark + (bright - dark) * envelope[i]);
    return filter(x) * envelope[i];
  });
  apply(data, createFilter('highpass', lowest));
  for (const [frequency, decibels] of body) apply(data, createFilter('peak', frequency, 1.1, decibels));
  normalisePeak([data], 1);
  return apply(data, (x) => saturate(x, drive));
}

/** Many players on one note: slightly detuned, never quite together, spread across the stage. */
export function renderSection(name, note, random) {
  const section = SECTIONS[name];
  const { seconds, players, detune, breath, chord = [0], hall } = section;
  const length = toSamples(seconds);
  const channels = [new Float32Array(length), new Float32Array(length)];
  let cents = 0;
  for (let player = 0; player < players; player++) {
    // Neighbours stray equally far to either side, which keeps the section as a whole in tune.
    cents = player % 2 ? -cents : detune * gaussian(random);
    const pitch = note + chord[player % chord.length] + cents / 100;
    addPlayer(channels, toHertz(pitch), player / (players - 1), section, random);
  }
  normaliseLevel(channels, 1);
  const envelope = createEnvelope(length, section);
  for (const data of channels) {
    const air = createNoise(length, random);
    for (let i = 0; i < length; i++) data[i] += breath * air[i];
    shapeTone(data, envelope, section);
  }
  return trimTail(normalisePeak(addReverb(channels, hall), PEAK));
}

/** Synthetic bass doubled by a sine an octave down. */
export function renderBass(note, random) {
  const length = toSamples(0.5);
  const envelope = createEnvelope(length, { attack: 0.006, hold: 0.09, release: 0.08 });
  const channels = [new Float32Array(length), new Float32Array(length)];
  for (const cents of [-7, 0, 7]) {
    addPlayer(channels, toHertz(note + cents / 100), 0.5 + cents / 40, { stagger: 0 }, random);
  }
  const hertz = toHertz(note);
  for (const data of channels) {
    shapeTone(data, envelope, { dark: 90, bright: 1500, lowest: 30, drive: 2, body: [[110, 3]] });
    for (let i = 0; i < length; i++) data[i] += 0.55 * Math.sin((2 * Math.PI * hertz * i) / sampleRate) * envelope[i];
  }
  return normalisePeak(channels, PEAK);
}

/** Resonant pluck for the fast figure that only plays under pressure. */
export function renderPluck(note, random) {
  const length = toSamples(0.34);
  const envelope = createEnvelope(length, { attack: 0.003, hold: 0.012, release: 0.06 });
  const channels = [new Float32Array(length), new Float32Array(length)];
  for (const cents of [-13, -5, 5, 13]) {
    addPlayer(channels, toHertz(note + cents / 100), 0.5 + cents / 32, { stagger: 0 }, random);
  }
  for (const data of channels) {
    shapeTone(data, envelope, { dark: 350, bright: 5200, lowest: 180, drive: 2.4, body: [[1700, 6]] });
  }
  return normalisePeak(channels, PEAK);
}

/** Struck bell: a few inharmonic partials, the higher ones dying first. */
export function renderBell(note) {
  const length = toSamples(1.8);
  const data = new Float32Array(length);
  const partials = [[1, 1, 0.7], [2, 0.6, 0.5], [2.76, 0.32, 0.3], [4.07, 0.22, 0.2], [5.4, 0.14, 0.12], [0.5, 0.25, 0.8]];
  for (const [ratio, level, decay] of partials) {
    const angle = (2 * Math.PI * toHertz(note) * ratio) / sampleRate;
    for (let i = 0; i < length; i++) data[i] += level * Math.sin(angle * i) * Math.exp(-i / sampleRate / decay);
  }
  const attack = toSamples(0.002);
  for (let i = 0; i < attack; i++) data[i] *= i / attack;
  return trimTail(normalisePeak(addReverb([data], { ...HALL, seconds: 2, level: 0.5 }), PEAK));
}
