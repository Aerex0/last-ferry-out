import { createGain, createGlide } from './nodes.js';

/** Undoes the 2.7 dB that browsers add behind a compressor with these settings, so quiet sounds pass unchanged. */
const OUTPUT_LEVEL = 0.73;
const PAUSED_LEVEL = 0.03;
const CEILING = 0.97;
const CEILING_KNEE = 0.72;
/** Slider positions sound even when loudness follows a curve. */
const VOLUME_CURVE = 1.5;
const RECOVERY = 0.22;
const PREVIEW_SECONDS = 1.2;

function createLimiter(audio, destination) {
  const node = audio.createDynamicsCompressor();
  node.threshold.value = -6;
  node.knee.value = 4;
  node.ratio.value = 20;
  node.attack.value = 0.002;
  node.release.value = 0.16;
  node.connect(destination);
  return node;
}

/** Straight line up to the knee, then bending towards the ceiling, so nothing the limiter misses can clip. */
function createCeiling(audio, destination) {
  const node = audio.createWaveShaper();
  const curve = new Float32Array(4097);
  const room = CEILING - CEILING_KNEE;
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    const over = Math.max(0, Math.abs(x) - CEILING_KNEE);
    curve[i] = Math.sign(x) * (Math.min(Math.abs(x), CEILING_KNEE) + room * Math.tanh(over / room));
  }
  node.curve = curve;
  node.connect(destination);
  return node;
}

/** Engine, effects and music buses with their own volume and ducking, into one limited output. */
export function createMixer(audio) {
  const output = createGain(audio, OUTPUT_LEVEL, createLimiter(audio, createCeiling(audio, audio.destination)));
  const createBus = () => {
    const volume = createGain(audio, 1, output);
    const duck = createGain(audio, 1, volume);
    return { duck, volume, setVolume: createGlide(volume.gain, 0.04) };
  };
  const engine = createBus();
  const effects = createBus();
  const music = createBus();
  let muted = false;
  let paused = false;

  const fadeOutput = (now, level) => {
    output.gain.cancelScheduledValues(now);
    output.gain.setTargetAtTime(level * OUTPUT_LEVEL, now, 0.09);
  };
  const updateOutput = (now) => fadeOutput(now, muted ? 0 : paused ? PAUSED_LEVEL : 1);

  /** The volume sliders are in the pause menu, so each change there is answered with a moment of sound. */
  const preview = (now) => {
    fadeOutput(now, 1);
    output.gain.setTargetAtTime(PAUSED_LEVEL * OUTPUT_LEVEL, now + PREVIEW_SECONDS, 0.3);
  };

  const duckBus = ({ duck }, now, seconds, depth) => {
    duck.gain.cancelScheduledValues(now);
    duck.gain.setTargetAtTime(1 - depth, now, 0.012);
    duck.gain.setTargetAtTime(1, now + seconds, RECOVERY);
  };

  return {
    output,
    engine: engine.duck,
    effects: effects.duck,
    music: music.duck,
    engineSend: engine.volume,
    effectsSend: effects.volume,
    /** Pulls buses down by the given shares for a moment, so that something else is heard. */
    duck(now, seconds, depths) {
      if (depths.engine) duckBus(engine, now, seconds, depths.engine);
      if (depths.effects) duckBus(effects, now, seconds, depths.effects);
      if (depths.music) duckBus(music, now, seconds, depths.music);
    },
    applySettings(now, settings) {
      muted = settings.muted;
      engine.setVolume(now, settings.engine ** VOLUME_CURVE);
      effects.setVolume(now, settings.effects ** VOLUME_CURVE);
      music.setVolume(now, settings.music ** VOLUME_CURVE);
      if (paused && !muted) preview(now);
      else updateOutput(now);
    },
    setPaused(now, value) {
      if (value === paused) return;
      paused = value;
      updateOutput(now);
    },
  };
}
