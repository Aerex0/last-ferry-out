import { createRandom } from '../../core/math.js';
import { cycleRate, loopCycles } from '../engineLayers.js';
import {
  sampleRate,
  applyLooped,
  centre,
  createDrift,
  createFilter,
  createNoise,
  createPipe,
  gaussian,
  normaliseLevel,
  saturate,
} from './dsp.js';

const LOOP_LEVEL = 0.16;

const CLEARANCE_VOLUME = 0.087;
const VALVE_FLOW = 1700;
const HEAT_RATIO = 1.35;
const EXHAUST = { opens: 130, lasts: 250 };
const INTAKE = { opens: 340, lasts: 230 };
const PIPE_PASSES = 6;
const TURBULENCE = 0.000045;

/** Ninety-degree V10: each bank fires evenly, the two together alternate between 90 and 54 degrees. */
const cylinderRandom = createRandom(5);
const CYLINDERS = [0, 90, 144, 234, 288, 378, 432, 522, 576, 666].map((fires, i) => ({
  fires: fires / 720,
  bank: i % 2,
  gain: 1 + 0.055 * gaussian(cylinderRandom),
  lag: 0.00012 * gaussian(cylinderRandom),
}));

const VOICES = {
  load: { charge: 5.5, spread: 0.045, steepness: 0.00063, hiss: 0.1, top: 7500, intake: 0.22, drive: 1.6 },
  overrun: { charge: 0.55, spread: 0.12, steepness: 0.00027, hiss: 0.1, top: 3500, intake: 0.05, drive: 1 },
  idle: { charge: 1.8, spread: 0.08, steepness: 0.00045, hiss: 0.1, top: 3500, intake: 0.1, drive: 1 },
};

const cylinderVolume = (degrees) => CLEARANCE_VOLUME + (1 - Math.cos((degrees * Math.PI) / 180)) / 2;

/** Valve lift and relative volume change for every sample of the exhaust stroke. */
function createExhaustStroke(samplesPerCycle) {
  const length = Math.round((EXHAUST.lasts / 720) * samplesPerCycle);
  const lift = new Float32Array(length);
  const squeeze = new Float32Array(length);
  const volume = new Float32Array(length);
  let previous = cylinderVolume(EXHAUST.opens);
  for (let i = 0; i < length; i++) {
    volume[i] = cylinderVolume(EXHAUST.opens + (i / length) * EXHAUST.lasts);
    lift[i] = Math.sin((Math.PI * i) / length);
    squeeze[i] = volume[i] - previous;
    previous = volume[i];
  }
  return { length, lift, squeeze, volume };
}

/** Gas leaving one cylinder: what combustion left behind blows down, then the piston pushes the rest out. */
function addExhaustPulse(flow, start, stroke, charge, gain) {
  const valveFlow = VALVE_FLOW / sampleRate;
  let pressure = charge;
  for (let i = 0; i < stroke.length; i++) {
    const speed = stroke.lift[i] * Math.sign(pressure - 1) * Math.sqrt(Math.abs(1 - 1 / pressure));
    pressure *= Math.exp((-HEAT_RATIO * (speed * valveFlow + stroke.squeeze[i])) / stroke.volume[i]);
    flow[(start + i) % flow.length] += gain * pressure * speed;
  }
}

function addIntakePulse(flow, start, length, gain) {
  for (let i = 0; i < length; i++) flow[(start + i) % flow.length] -= gain * Math.sin((Math.PI * i) / length) ** 2;
}

/** Loud waves travel faster than quiet ones, so their fronts steepen on the way down the pipe. Both shifts are in seconds. */
function propagate(wave, steepness, turbulence) {
  const { length } = wave;
  const stretch = sampleRate / PIPE_PASSES;
  let from = wave;
  let to = new Float32Array(length);
  for (let pass = 0; pass < PIPE_PASSES; pass++) {
    for (let i = 0; i < length; i++) {
      const position = i + length + (from[i] * steepness + turbulence[i]) * stretch;
      const index = Math.floor(position);
      const near = from[index % length];
      to[i] = near + (from[(index + 1) % length] - near) * (position - index);
    }
    [from, to] = [to, from];
  }
  return from;
}

/** The open end of a pipe radiates changes in flow, so high notes carry better than low ones. */
function createRadiation(corner, body) {
  const pole = 1 - Math.exp((-2 * Math.PI * corner) / sampleRate);
  let slow = 0;
  return (x) => {
    slow += (x - slow) * pole;
    return x - slow + body * x;
  };
}

function runExhaust(flow, bank, voice, random) {
  const { length } = flow;
  normaliseLevel([flow], 1);
  const hiss = createNoise(length, random);
  applyLooped(hiss, createFilter('highpass', 400));
  applyLooped(hiss, createFilter('lowpass', 4000));
  for (let i = 0; i < length; i++) hiss[i] *= voice.hiss * Math.abs(flow[i]) ** 1.3;

  centre(flow);
  applyLooped(flow, createPipe(0.0018 + bank * 0.0001, -0.3, 5000));
  normaliseLevel([flow], 1);
  const turbulence = createDrift(length, 1200, random).map((value) => value * TURBULENCE);
  const wave = propagate(flow, voice.steepness, turbulence);
  applyLooped(wave, createPipe(0.0046 + bank * 0.0004, -0.4, 2500));
  for (let i = 0; i < length; i++) wave[i] += hiss[i];

  applyLooped(wave, createRadiation(1600, 0.35));
  applyLooped(wave, createFilter('highpass', 60));
  applyLooped(wave, createFilter('peak', 110, 0.8, 4));
  applyLooped(wave, createFilter('peak', 210, 1, 3));
  applyLooped(wave, createFilter('peak', 2600, 1, 4));
  applyLooped(wave, createFilter('lowpass', voice.top));
  normaliseLevel([wave], 0.3);
  for (let i = 0; i < length; i++) wave[i] = saturate(wave[i], voice.drive);
  return normaliseLevel([centre(wave)], 1)[0];
}

function runIntake(flow, random) {
  const { length } = flow;
  for (let i = 0; i < length; i++) flow[i] *= 0.85 + 0.3 * random();
  const howl = new Float32Array(length);
  for (const [frequency, level] of [[320, 1], [760, 0.7], [1350, 0.45]]) {
    const [band] = normaliseLevel([applyLooped(flow.slice(), createFilter('bandpass', frequency, 3))], level);
    for (let i = 0; i < length; i++) howl[i] += band[i];
  }
  return howl;
}

/** Ticks of the valve gear, one per valve pair closing. */
function renderValveGear(length, samplesPerCycle, random) {
  const ticks = createNoise(length, random);
  applyLooped(ticks, createFilter('bandpass', 5200, 1.2));
  const spacing = samplesPerCycle / 20;
  let loudness = 1;
  let previous = -1;
  for (let i = 0; i < length; i++) {
    const tick = Math.floor(i / spacing);
    if (tick !== previous) loudness = 0.4 + 0.6 * random();
    previous = tick;
    ticks[i] *= loudness * Math.exp((-5 * (i - tick * spacing)) / spacing);
  }
  return normaliseLevel([ticks], 1)[0];
}

/** One seamless stereo loop of the engine held at `rpm` (0..1 of the redline). */
export function renderEngineLoop(rpm, voiceName, random) {
  const voice = VOICES[voiceName];
  const cycles = loopCycles(rpm);
  const length = Math.round((cycles / cycleRate(rpm)) * sampleRate);
  const samplesPerCycle = length / cycles;
  const stroke = createExhaustStroke(samplesPerCycle);
  const intakeLength = Math.round((INTAKE.lasts / 720) * samplesPerCycle);
  const wander = createDrift(length, 6, random);
  const banks = [new Float32Array(length), new Float32Array(length)];
  const intakeFlow = new Float32Array(length);

  for (let cycle = 0; cycle < cycles; cycle++) {
    for (const { fires, bank, gain, lag } of CYLINDERS) {
      const due = (cycle + fires) * samplesPerCycle;
      const jitter = (0.015 * wander[Math.floor(due)] + 0.0014 * gaussian(random)) * samplesPerCycle + lag * sampleRate;
      const at = (angle) => Math.round(due + jitter + (angle / 720) * samplesPerCycle) + length;
      const charge = Math.max(0.3, voice.charge * (1 + voice.spread * gaussian(random)));
      addExhaustPulse(banks[bank], at(EXHAUST.opens), stroke, charge, gain);
      addIntakePulse(intakeFlow, at(INTAKE.opens), intakeLength, 1 + 0.1 * gaussian(random));
    }
  }

  const [left, right] = banks.map((flow, bank) => runExhaust(flow, bank, voice, random));
  const intake = runIntake(intakeFlow, random);
  const valves = renderValveGear(length, samplesPerCycle, random);
  const channels = [new Float32Array(length), new Float32Array(length)];
  for (let i = 0; i < length; i++) {
    const middle = voice.intake * intake[i] + 0.04 * valves[i];
    channels[0][i] = 0.8 * left[i] + 0.45 * right[i] + middle;
    channels[1][i] = 0.45 * left[i] + 0.8 * right[i] + middle;
  }
  return normaliseLevel(channels, LOOP_LEVEL);
}
