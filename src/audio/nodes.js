export function createGain(audio, value, destination) {
  const node = audio.createGain();
  node.gain.value = value;
  if (destination) node.connect(destination);
  return node;
}

export function createFilter(audio, type, frequency, q, destination) {
  const node = audio.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = q;
  node.connect(destination);
  return node;
}

/** Steers an AudioParam smoothly towards a value. Schedules nothing while the value holds still or is not a number. */
export function createGlide(param, seconds = 0.05) {
  let target = param.value;
  return (now, value) => {
    const hasMoved = Math.abs(value - target) > Math.abs(target) * 0.003 + 0.0003;
    if (!hasMoved) return;
    target = value;
    param.setTargetAtTime(value, now, seconds);
  };
}

/** A buffer that never stops, silent until its level is raised. */
export function createLoop(audio, buffer, destination, seconds) {
  const gain = createGain(audio, 0, destination);
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.connect(gain);
  source.start();
  return { level: createGlide(gain.gain, seconds), rate: createGlide(source.playbackRate, seconds) };
}
