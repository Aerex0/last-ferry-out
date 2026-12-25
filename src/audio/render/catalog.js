import { LOAD_BANDS, OVERRUN_BANDS } from '../engineLayers.js';
import { SAMPLED_NOTES, STRING_TAKES } from '../music/palette.js';
import { STEPS_PER_BAR, STEP_SECONDS } from '../music/score.js';
import * as beds from './beds.js';
import * as car from './carNoises.js';
import * as collapse from './collapse.js';
import * as drums from './drums.js';
import { renderEngineLoop } from './engineLoops.js';
import { renderFerryHorn } from './horn.js';
import * as impacts from './impacts.js';
import { renderBass, renderBell, renderPluck, renderSection } from './instruments.js';
import { addReverb } from './reverb.js';

const IDLE = 0.2;

const takes = (count, render) => Array.from({ length: count }, (_, i) => (random) => render(random, i));
const engineLoops = (bands, voice) =>
  bands.map((rpm) => (random) => renderEngineLoop(rpm, rpm < IDLE ? 'idle' : voice, random));
const section = (name, count = 1) =>
  SAMPLED_NOTES[name].flatMap((note) => takes(count, (random) => renderSection(name, note, random)));

const CLICK = new Float32Array(1).fill(1);
const space = (options) => () => addReverb([CLICK], { level: 1, dry: 0, ...options });

/** Every sound by group and name, as functions of a random source; more than one per name means takes or notes. */
export const SOUNDS = {
  car: {
    engineLoad: engineLoops(LOAD_BANDS, 'load'),
    engineOverrun: engineLoops(OVERRUN_BANDS, 'overrun'),
    turbine: [car.renderTurbine],
    exhaustPop: takes(6, car.renderExhaustPop),
    gearShift: takes(4, car.renderGearShift),
    boostStart: takes(2, car.renderBoostStart),
    boostEnd: takes(2, car.renderBoostEnd),
  },
  world: {
    street: [space({ seconds: 0.7, size: 0.9, damping: 3000 })],
    tunnelSpace: [space({ seconds: 2, size: 1.5, damping: 2600 })],
    wind: [beds.renderWind],
    road: [beds.renderRoad],
    screech: [beds.renderScreech],
    skid: [beds.renderSkid],
    drone: [collapse.renderDrone],
    roar: [collapse.renderRoar],
    heavyImpact: takes(4, impacts.renderHeavyImpact),
    lightImpact: takes(6, impacts.renderLightImpact),
    debrisLanding: takes(5, impacts.renderDebrisLanding),
    nearMiss: takes(4, impacts.renderNearMiss),
    landing: takes(3, impacts.renderLanding),
    splash: takes(3, impacts.renderSplash),
    ferryHorn: [renderFerryHorn],
    crack: takes(5, collapse.renderCrack),
    groan: takes(4, collapse.renderGroan),
    rubble: [collapse.renderRubble],
    rain: [beds.renderRain],
    water: [beds.renderWater],
    tunnel: [beds.renderTunnel],
    sand: [beds.renderSand],
  },
  music: {
    taiko: takes(3, drums.renderTaiko),
    tom: takes(3, drums.renderTom),
    snare: takes(3, drums.renderSnare),
    clack: takes(2, drums.renderClack),
    tick: takes(3, drums.renderTick),
    anvil: takes(1, drums.renderAnvil),
    crash: takes(1, drums.renderCrash),
    boom: takes(1, drums.renderBoom),
    fall: takes(1, drums.renderFall),
    riser: [(random) => drums.renderRiser(2 * STEPS_PER_BAR * STEP_SECONDS, random)],
    bass: SAMPLED_NOTES.bass.map((note) => (random) => renderBass(note, random)),
    strings: section('strings', STRING_TAKES),
    pad: section('pad'),
    horns: section('horns'),
    braam: section('braam'),
    stab: section('stab'),
    pluck: SAMPLED_NOTES.pluck.map((note) => (random) => renderPluck(note, random)),
    tremolo: section('tremolo'),
    bell: SAMPLED_NOTES.bell.map((note) => () => renderBell(note)),
  },
};
