import { createGain } from '../nodes.js';
import { createBand } from './band.js';
import { createStepClock } from './clock.js';
import { LAYERS, barAt, chooseMovement, easeIntensity, isQuiet, layerLevels, targetIntensity } from './director.js';
import { createOrchestra } from './orchestra.js';
import { FINAL_STRETCH, MOVEMENTS, STEPS_PER_BAR, STEPS_PER_BEAT, STEP_SECONDS } from './score.js';
import { createStings } from './stings.js';

/** The riser lasts two bars; at cruising speed that is about this share of a lap. */
const RISER_LEAD = 0.035;
const AFTERMATH_SECONDS = 2.2;
const LAYER_LEVEL = 0.52;
const STING_LEVEL = 1.5;

/** The score, played live from samples: movements follow the route, layers follow the pressure. */
export function createMusic(audio, mixer, sounds, now) {
  const orchestra = createOrchestra(audio, sounds);
  const band = createBand(orchestra);
  const score = createGain(audio, LAYER_LEVEL, mixer.music);
  const stings = createStings(orchestra, createGain(audio, STING_LEVEL, mixer.music));
  let performance = null;
  let intensity = 0;
  let current = 'title';
  let nearFinale = false;

  /** Every performance has its own layers, so ending one also silences what it has already scheduled. */
  const begin = (time) => {
    performance = {
      clock: createStepClock(STEP_SECONDS, time),
      layers: Object.fromEntries(LAYERS.map((name) => [name, createGain(audio, 0, score)])),
      bar: null,
      hadRiser: false,
      levelledAt: -1,
    };
  };

  const end = (time) => {
    for (const layer of Object.values(performance.layers)) {
      layer.gain.cancelScheduledValues(time);
      layer.gain.setTargetAtTime(0, time, 0.03);
    }
  };

  const enterBar = (time) => {
    const { layers, bar } = performance;
    const isNew = bar?.name !== current;
    const count = isNew ? 0 : bar.count + 1;
    const movement = MOVEMENTS[current];
    performance.bar = { name: current, layers, movement, count, chord: movement.bars[barAt(movement, count)] };
    if (isQuiet(current)) return;
    if (isNew) band.announce(performance.bar, time);
    if (nearFinale && !performance.hadRiser) orchestra.hit('riser', layers.percussion, time, 1);
    performance.hadRiser ||= nearFinale;
  };

  const playStep = (step, time) => {
    const position = step % STEPS_PER_BAR;
    if (position === 0 || !performance.bar) enterBar(time);
    const { bar } = performance;
    if (isQuiet(bar.name)) band.playQuietly(bar, position, time);
    else band.playFully(bar, position, time);
  };

  /** Layers only change level on a beat. */
  const setLevels = (now) => {
    const beat = performance.clock.next(now, STEPS_PER_BEAT);
    if (beat === performance.levelledAt) return;
    performance.levelledAt = beat;
    const levels = layerLevels(isQuiet(current), intensity);
    for (const name of LAYERS) performance.layers[name].gain.setTargetAtTime(levels[name], beat, 0.12);
  };

  begin(now);

  return {
    /** A fresh run starts on its first bar at once. */
    restart(now) {
      end(now);
      begin(now + 0.05);
      intensity = 0;
    },
    checkpoint(now) {
      const { clock, bar } = performance;
      if (bar) stings.checkpoint(clock.next(now, 2), bar.chord);
    },
    countDown: (now, urgency) => stings.countDown(now, urgency),
    /** outcome: escaped waits for the beat, the others cut in. */
    finish(now, outcome) {
      const time = outcome === 'escaped' ? performance.clock.next(now, STEPS_PER_BEAT) : now;
      end(time);
      stings[outcome](time);
      begin(time + AFTERMATH_SECONDS);
    },
    update(now, elapsed, run, zone) {
      current = chooseMovement(run, zone);
      nearFinale = current !== 'finale' && run.progress > FINAL_STRETCH - RISER_LEAD;
      intensity = easeIntensity(intensity, targetIntensity(run), elapsed);
      performance.clock.advance(now, playStep);
      setLevels(now);
    },
  };
}
