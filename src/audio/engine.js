import { clamp } from '../core/math.js';
import { LOAD_BANDS, OVERRUN_BANDS, layerWeights, rateFactor } from './engineLayers.js';
import { createGain, createGlide, createLoop } from './nodes.js';
import { createShuffle, createVoices } from './voices.js';

const LEVEL = { load: 0.62, overrun: 0.34, turbine: 0.3, pops: 0.5, shift: 0.5, boost: 0.6 };
const CUT_SECONDS = 0.055;
const BLIP_SECONDS = 0.18;
const BLIP_HEIGHT = 0.07;
const SHIFT_INTERVAL = 0.12;
const LIFTED = 0.35;
const IDLE = 0.15;
const LEAD_IN = 0.05;

/** The one signal that turns all engine loops, so that they keep firing in step and blend into a single engine. */
function createCrankshaft(audio) {
  const crankshaft = audio.createConstantSource();
  crankshaft.offset.value = IDLE;
  crankshaft.start();
  return crankshaft;
}

function createLayers(audio, crankshaft, buffers, bands, destination) {
  const levels = buffers.map((buffer, i) => {
    const gain = createGain(audio, 0, destination);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = 0;
    crankshaft.connect(createGain(audio, rateFactor(bands[i], buffer.duration), source.playbackRate));
    source.connect(gain);
    source.start(audio.currentTime + LEAD_IN);
    return createGlide(gain.gain, 0.035);
  });
  const weights = new Float32Array(bands.length);
  return (now, rpm, level) => {
    layerWeights(bands, rpm, weights);
    for (let i = 0; i < levels.length; i++) levels[i](now, weights[i] * level);
  };
}

export function createEngine(audio, mixer, sounds) {
  const ignition = createGain(audio, 1, mixer.engine);
  const crankshaft = createCrankshaft(audio);
  const turn = createGlide(crankshaft.offset, 0.035);
  const setLoad = createLayers(audio, crankshaft, sounds.engineLoad, LOAD_BANDS, ignition);
  const setOverrun = createLayers(audio, crankshaft, sounds.engineOverrun, OVERRUN_BANDS, ignition);
  const turbine = createLoop(audio, sounds.turbine[0], mixer.engine, 0.28);
  const voices = createVoices(audio, mixer.engine, 6);
  const pick = createShuffle();
  let gear = 1;
  let shiftedAt = -1;
  let blipEnds = 0;
  let wasOnThrottle = false;
  let crackleEnds = 0;
  let nextPop = 0;

  const cutIgnition = (now) => {
    ignition.gain.cancelScheduledValues(now);
    ignition.gain.setTargetAtTime(0.12, now, 0.008);
    ignition.gain.setTargetAtTime(1.2, now + CUT_SECONDS, 0.014);
    ignition.gain.setTargetAtTime(1, now + CUT_SECONDS + 0.09, 0.06);
  };

  /** Lifting off at speed leaves fuel in the exhaust; it goes off in a ragged burst. */
  const crackle = (now, power, rpm) => {
    const onThrottle = power > LIFTED;
    if (wasOnThrottle && !onThrottle && rpm > 0.45) crackleEnds = now + 0.5 + 0.9 * Math.random();
    wasOnThrottle = onThrottle;
    if (onThrottle || now > crackleEnds || now < nextPop) return;
    const pan = 0.5 * (Math.random() - 0.5);
    voices.play(now, pick(sounds.exhaustPop), {
      level: LEVEL.pops * (0.35 + 0.65 * Math.random()),
      rate: 0.85 + 0.35 * Math.random(),
      pan,
    });
    nextPop = now + 0.03 + 0.2 * Math.random() ** 2;
  };

  return {
    shift(now, newGear) {
      if (now - shiftedAt < SHIFT_INTERVAL) return;
      const up = newGear > gear;
      shiftedAt = now;
      cutIgnition(now);
      if (!up) blipEnds = now + BLIP_SECONDS;
      const level = LEVEL.shift * (up ? 1 : 0.6);
      voices.play(now + CUT_SECONDS * 0.7, pick(sounds.gearShift), { level, rate: 0.95 + 0.1 * Math.random() });
    },

    boost(now, active) {
      const sound = active ? sounds.boostStart : sounds.boostEnd;
      voices.play(now, pick(sound), { level: LEVEL.boost * (active ? 1 : 0.5), priority: 2 });
    },

    /** level scales the whole car, pace below 1 slows it down with the game. */
    update(now, player, level, pace) {
      const { rpm, throttle, boosting } = player;
      const blip = BLIP_HEIGHT * clamp((blipEnds - now) / BLIP_SECONDS, 0, 1);
      const speed = Math.max(0.1, rpm + blip) * pace;
      const power = boosting ? 1 : throttle;
      const loudness = level * (0.45 + 0.55 * rpm);
      const angle = (power * Math.PI) / 2;
      turn(now, speed);
      setLoad(now, speed, LEVEL.load * loudness * Math.sin(angle) * (boosting ? 1.12 : 1));
      setOverrun(now, speed, LEVEL.overrun * loudness * Math.cos(angle));
      turbine.level(now, LEVEL.turbine * level * (boosting ? 1 : 0.1 * power * rpm));
      turbine.rate(now, (boosting ? 1.15 : 0.45 + 0.3 * power * rpm) * pace);
      crackle(now, power, rpm);
      gear = player.gear;
    },
  };
}
