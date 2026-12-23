import { createGain, createGlide } from './nodes.js';

/** Echo of the surroundings on the car and everything around it; update() sets how much there is, 0..1. */
function createEcho(audio, mixer, impulse, level) {
  const room = audio.createConvolver();
  room.buffer = impulse;
  room.connect(mixer.output);
  const send = createGain(audio, 0, room);
  mixer.engineSend.connect(send);
  mixer.effectsSend.connect(send);
  const glide = createGlide(send.gain, 0.25);
  return { update: (now, amount) => glide(now, level * amount) };
}

export const createStreetEcho = (audio, mixer, { street }) => createEcho(audio, mixer, street[0], 0.16);
export const createTunnelEcho = (audio, mixer, { tunnelSpace }) => createEcho(audio, mixer, tunnelSpace[0], 0.75);
