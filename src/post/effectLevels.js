import { clamp, damp, smoothstep } from '../core/math.js';

const BLUR_KMH = [80, 220];
/** Seconds the imagined shutter stays open. */
const SHUTTER = 1 / 240;
const BLOOM_SCALE = 0.9;
const FRINGE = { speed: 0.0004, boost: 0.0004, impact: 0.012, caught: 0.008 };
const SHAFTS = 0.8;
const AIR = 0.6;
const ADAPTATION = { rate: 0.9, strength: 0.35 };

/** Target look per state; the values glide from one to the next. */
const LOOKS = {
  title: { exposure: 0.95, saturation: 0.95, vignette: 0.55, glow: 1.15, air: 1, dust: 0 },
  running: { exposure: 1, saturation: 1, vignette: 0.32, glow: 1, air: 1, dust: 0 },
  paused: { exposure: 0.52, saturation: 0.35, vignette: 0.5, glow: 0.7, air: 1, dust: 0 },
  escaped: { exposure: 0.94, saturation: 1.1, vignette: 0.5, glow: 1.15, air: 0.25, dust: 0 },
  caught: { exposure: 0.62, saturation: 0.28, vignette: 0.75, glow: 0.8, air: 1, dust: 1 },
  timeout: { exposure: 0.6, saturation: 0.35, vignette: 0.7, glow: 0.8, air: 1, dust: 0 },
};
const LOOK_RATE = { paused: 9, caught: 3.2, escaped: 1.6, timeout: 1.4, title: 2.4, running: 5 };

const lookName = ({ phase, outcome }) => {
  const name = phase === 'over' ? outcome : phase;
  return name in LOOKS ? name : 'running';
};

/** Two quick beats, then a rest; phase counts whole beats. */
export const heartbeat = (phase) => {
  const t = phase - Math.floor(phase);
  return Math.exp(-(((t - 0.12) / 0.07) ** 2)) + 0.6 * Math.exp(-(((t - 0.36) / 0.09) ** 2));
};

/** How strong every effect is right now, from the car, the run and the zone. No WebGL here. */
export function createEffectLevels({ events }) {
  const look = { ...LOOKS.title };
  const levels = {
    time: 0, frame: 0, flow: 0, travel: 0, fringe: 0, glow: 0, contact: 0, air: 0, shafts: 0, haze: 0, rain: 0,
    danger: 0, dust: 0, exposure: 1, saturation: 1, vignette: 0,
  };
  let previous = 0;
  let boost = 0;
  let impact = 0;
  let splash = 0;
  let beat = 0;
  let eye = null;
  let caughtFor = 0;

  events.on('impact', ({ heavy, strength = 1 }) => {
    impact = Math.max(impact, heavy ? 0.6 + 0.4 * strength : 0.3);
  });
  events.on('splash', () => (splash = 1));

  const glide = (elapsed, name) => {
    const target = LOOKS[name];
    for (const key in look) look[key] = damp(look[key], target[key], LOOK_RATE[name], elapsed);
  };

  /** Eyes lag behind the light: dim on entering the tunnel, dazzled on leaving it. */
  const adapt = (elapsed, enclosed) => {
    eye = eye === null ? enclosed : damp(eye, enclosed, ADAPTATION.rate, elapsed);
    return 1 + (eye - enclosed) * ADAPTATION.strength;
  };

  const update = (now, player, run, atmosphere) => {
    const elapsed = clamp((now - previous) / 1000, 0, 0.1);
    previous = now;
    const name = lookName(run);
    const driving = run.phase === 'running' || run.phase === 'paused';
    const pace = smoothstep(BLUR_KMH[0], BLUR_KMH[1], player.speed * 3.6);

    glide(elapsed, name);
    boost = damp(boost, driving && player.boosting ? 1 : 0, 6, elapsed);
    impact = damp(impact, 0, 4, elapsed);
    splash = damp(splash, 0, 1.6, elapsed);
    caughtFor = name === 'caught' ? caughtFor + elapsed : 0;
    const threat = run.phase === 'running' ? run.wave.proximity : 0;
    beat = (beat + elapsed * (1.1 + 1.3 * threat)) % 1;
    const shock = caughtFor > 0 ? heartbeat(caughtFor * 1.4) * Math.exp(-caughtFor * 0.8) : 0;

    levels.time = (levels.time + elapsed) % 600;
    levels.frame = (levels.frame + 1) % 64;
    levels.flow = (levels.flow + elapsed * (0.3 + player.speed * 0.05)) % 1000;
    levels.travel = name === 'caught' ? 0 : player.speed * SHUTTER * pace * (1 + 0.4 * boost + 0.4 * impact);
    levels.fringe =
      pace * FRINGE.speed + boost * FRINGE.boost + impact * FRINGE.impact + shock * FRINGE.caught;
    levels.glow = atmosphere.bloom * BLOOM_SCALE * look.glow * (1 + 0.25 * boost);
    levels.contact = 1;
    levels.air = AIR * look.air * (1 - atmosphere.enclosed);
    levels.rain = clamp(atmosphere.rain * (1 - atmosphere.enclosed) + splash, 0, 1);
    levels.haze = atmosphere.dust * (1 - atmosphere.wetness) * (1 - atmosphere.enclosed);
    const lowSun = (1 - smoothstep(0.35, 0.65, atmosphere.sunElevation)) * smoothstep(0.4, 3, atmosphere.sunIntensity);
    levels.shafts = SHAFTS * look.air * lowSun * (1 - atmosphere.enclosed);
    levels.danger = threat * threat * (0.55 + 0.45 * heartbeat(beat));
    levels.dust = look.dust;
    levels.exposure = look.exposure * adapt(elapsed, atmosphere.enclosed) * (1 + shock * 0.25);
    levels.saturation = look.saturation;
    levels.vignette = look.vignette + shock * 0.2;
    return levels;
  };

  return { update };
}
