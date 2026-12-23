import { clamp } from '../core/math.js';
import { createFilter, createGain, createGlide, createNoiseLoop, createOscillator } from './synth.js';

const TOP_SPEED = 98;

/** Continuous beds: tyres, wind, rain, water, collapse rumble and the tunnel reverb. */
export function createAmbience(audio, mixer) {
  const createBed = (type, frequency, q) => {
    const filter = createFilter(audio, type, frequency, q);
    const gain = createGain(audio, 0, mixer.sfx);
    filter.connect(gain);
    createNoiseLoop(audio, mixer.noise, filter);
    return { level: createGlide(audio, gain.gain), tone: createGlide(audio, filter.frequency), filter, gain };
  };

  const screech = createBed('bandpass', 1500, 9);
  const squeal = createOscillator(audio, 'triangle', 900, createGain(audio, 0.05, screech.gain));
  createOscillator(audio, 'sine', 17, createGain(audio, 45, squeal.frequency));
  const wind = createBed('lowpass', 500, 0.5);
  const rain = createBed('highpass', 3200, 0.4);
  const water = createBed('bandpass', 2400, 0.8);
  const rumble = createBed('lowpass', 95, 1.2);
  const roar = createBed('bandpass', 260, 0.8);
  const subGain = createGain(audio, 0, mixer.sfx);
  createOscillator(audio, 'sine', 34, subGain);
  const sub = createGlide(audio, subGain.gain, 0.2);
  const reverb = createGlide(audio, mixer.send.gain, 0.3);

  return {
    update({ speed, slip, waterDepth, grounded }, proximity, { rain: rainfall, enclosed }) {
      const pace = clamp(speed / TOP_SPEED, 0, 1);
      const skid = grounded ? clamp((slip - 0.15) / 0.85, 0, 1) * Math.min(1, pace * 3) : 0;
      screech.level(skid * 0.55);
      screech.tone(1100 + pace * 700);
      wind.level(pace * pace * 0.4);
      wind.tone(300 + pace * 1100);
      rain.level(rainfall * 0.07);
      water.level(clamp(waterDepth / 0.16, 0, 1) * pace * 0.75);
      water.tone(1500 + pace * 2000);
      rumble.level(0.12 + proximity * proximity * 1.6);
      roar.level(proximity * proximity * 0.55);
      sub(proximity * proximity * 0.22);
      reverb(enclosed * 0.6);
    },
    silence() {
      for (const bed of [screech, wind, rain, water, rumble, roar]) bed.level(0);
      sub(0);
    },
  };
}
