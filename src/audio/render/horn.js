import { apply, createFilter, normalisePeak, sampleRate, toSamples, trimTail } from './dsp.js';
import { addReverb } from './reverb.js';

/** E and the B above it, the key in which the music ends. */
const PITCHES = [82.41, 123.47];
const HARMONICS = 14;
const BLAST = { seconds: 2.7, rise: 0.16, fall: 0.22 };
const HARBOUR = { seconds: 3.4, level: 0.5, size: 1.9, damping: 1500 };

/** Air pressure behind the horn: builds up fast and lets go with a sigh. */
const pressureAt = (time) => Math.min(1, time / BLAST.rise) * Math.min(1, Math.exp((BLAST.seconds - time) / BLAST.fall));

/** A buzzing reed: the more pressure, the higher the pitch and the brighter the sound. */
function addReed(blast, pitch) {
  let phase = 0;
  for (let i = 0; i < blast.length; i++) {
    const pressure = pressureAt(i / sampleRate);
    phase += (2 * Math.PI * pitch * (0.955 + 0.045 * pressure)) / sampleRate;
    const steepness = 1.9 - 1.15 * pressure;
    for (let k = 1; k <= HARMONICS; k++) blast[i] += pressure * k ** -steepness * Math.sin(k * phase + k * k * 0.4);
  }
}

/** One long blast of a ferry some way off, with the harbour's echo. */
export function renderFerryHorn() {
  const blast = new Float32Array(toSamples(BLAST.seconds + 5 * BLAST.fall));
  for (const pitch of PITCHES) addReed(blast, pitch);
  apply(blast, createFilter('lowpass', 1300));
  return trimTail(normalisePeak(addReverb([blast], HARBOUR), 0.9));
}
