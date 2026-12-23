import { createDrive, createGain, createNoiseBuffer } from './synth.js';

export const MASTER_LEVEL = 0.4;
const CEILING = 0.97;

function createImpulse(audio, seconds) {
  const length = Math.floor(audio.sampleRate * seconds);
  const buffer = audio.createBuffer(2, length, audio.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
  }
  return buffer;
}

/** Buses into a compressor and a soft ceiling, so the output can never clip. */
export function createMixer(audio) {
  const master = createGain(audio, MASTER_LEVEL);
  const compressor = audio.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.ratio.value = 10;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.2;
  const ceiling = createDrive(audio, 1.6);
  master
    .connect(compressor)
    .connect(ceiling)
    .connect(createGain(audio, CEILING, audio.destination));

  const sfx = createGain(audio, 0.8, master);
  const music = createGain(audio, 0.5, master);
  const reverb = audio.createConvolver();
  reverb.buffer = createImpulse(audio, 1.6);
  const send = createGain(audio, 0, reverb);
  sfx.connect(send);
  reverb.connect(createGain(audio, 0.5, master));

  return { master, sfx, music, send, noise: createNoiseBuffer(audio) };
}
