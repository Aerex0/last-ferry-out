import { createDrive, createFilter, createGain, createGlide, createNoiseLoop, createOscillator } from './synth.js';

const IDLE_PITCH = 42;
const PITCH_RANGE = 150;

const LAYERS = [
  { type: 'sawtooth', ratio: 1, level: 0.3 },
  { type: 'sawtooth', ratio: 1.008, level: 0.3 },
  { type: 'square', ratio: 0.5, level: 0.22 },
  { type: 'sawtooth', ratio: 2.01, level: 0.12 },
];

export function createEngine(audio, mixer) {
  const output = createGain(audio, 0, mixer.sfx);
  const lowpass = createFilter(audio, 'lowpass', 600, 1.4);
  const drive = createDrive(audio, 3);
  drive.connect(lowpass).connect(output);

  const voices = LAYERS.map(({ type, ratio, level }) => {
    const oscillator = createOscillator(audio, type, IDLE_PITCH * ratio, createGain(audio, level, drive));
    return { ratio, pitch: createGlide(audio, oscillator.frequency, 0.04) };
  });
  const sub = createOscillator(audio, 'sine', IDLE_PITCH / 2, createGain(audio, 0.5, output));
  const subPitch = createGlide(audio, sub.frequency, 0.04);

  const intake = createFilter(audio, 'bandpass', 500, 1.2);
  const intakeGain = createGain(audio, 0.05, drive);
  intake.connect(intakeGain);
  createNoiseLoop(audio, mixer.noise, intake);

  const volume = createGlide(audio, output.gain);
  const brightness = createGlide(audio, lowpass.frequency);
  const intakePitch = createGlide(audio, intake.frequency);
  const load = createGlide(audio, intakeGain.gain);

  return {
    update({ rpm, gear, throttle }, level) {
      const pitch = IDLE_PITCH + rpm * PITCH_RANGE + gear * 4;
      for (const voice of voices) voice.pitch(pitch * voice.ratio);
      subPitch(pitch / 2);
      intakePitch(pitch * 7);
      load(0.04 + throttle * 0.3);
      brightness(350 + rpm * 1300 + throttle * 1400);
      volume(level * (0.17 + throttle * 0.09 + rpm * 0.05));
    },
  };
}
