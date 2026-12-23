export const createGain = (audio, value, destination) => {
  const node = audio.createGain();
  node.gain.value = value;
  if (destination) node.connect(destination);
  return node;
};

export const createFilter = (audio, type, frequency, q = 0.7) => {
  const node = audio.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = q;
  return node;
};

export function createOscillator(audio, type, frequency, destination) {
  const node = audio.createOscillator();
  node.type = type;
  node.frequency.value = frequency;
  node.connect(destination);
  node.start();
  return node;
}

export function createNoiseBuffer(audio, seconds = 2) {
  const buffer = audio.createBuffer(1, audio.sampleRate * seconds, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function createNoiseLoop(audio, buffer, destination) {
  const node = audio.createBufferSource();
  node.buffer = buffer;
  node.loop = true;
  node.connect(destination);
  node.start(0, Math.random() * buffer.duration);
  return node;
}

export function createDrive(audio, amount) {
  const node = audio.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  node.curve = curve;
  return node;
}

/** Smoothly steers an AudioParam, scheduling nothing while the value holds still. */
export function createGlide(audio, param, seconds = 0.08) {
  let last = param.value;
  return (value) => {
    if (Math.abs(value - last) <= Math.abs(last) * 0.005 + 0.0005) return;
    last = value;
    param.setTargetAtTime(value, audio.currentTime, seconds);
  };
}

/** Attack and exponential decay on a fresh gain node, for one-shot sounds. */
export function createEnvelope(audio, destination, time, peak, attack, decay) {
  const node = createGain(audio, 0, destination);
  node.gain.setValueAtTime(0, time);
  node.gain.linearRampToValueAtTime(peak, time + attack);
  node.gain.exponentialRampToValueAtTime(0.0001, time + attack + decay);
  return node;
}

export function playTone(audio, destination, { time, type, from, to = from, peak, attack = 0.005, decay }) {
  const envelope = createEnvelope(audio, destination, time, peak, attack, decay);
  const source = audio.createOscillator();
  source.type = type;
  source.frequency.setValueAtTime(from, time);
  source.frequency.exponentialRampToValueAtTime(to, time + attack + decay);
  source.connect(envelope);
  source.onended = () => envelope.disconnect();
  source.start(time);
  source.stop(time + attack + decay + 0.02);
}

export function playNoise(
  audio,
  destination,
  buffer,
  { time, filter, from, to = from, q, peak, attack = 0.005, decay },
) {
  const envelope = createEnvelope(audio, destination, time, peak, attack, decay);
  const shape = createFilter(audio, filter, from, q);
  shape.frequency.setValueAtTime(from, time);
  shape.frequency.exponentialRampToValueAtTime(to, time + attack + decay);
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.connect(shape).connect(envelope);
  source.onended = () => envelope.disconnect();
  source.start(time, Math.random() * buffer.duration);
  source.stop(time + attack + decay + 0.02);
}
