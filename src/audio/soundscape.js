import { RULES } from '../config.js';
import { damp } from '../core/math.js';
import { createAmbience } from './ambience.js';
import { createCollapse } from './collapse.js';
import { createEffects } from './effects.js';
import { createEngine } from './engine.js';
import { createMixer } from './mixer.js';
import { createMusic } from './music/music.js';
import { createStreetEcho, createTunnelEcho } from './space.js';

/** Every part of the soundscape with the group of sounds it needs. */
const PARTS = [
  { name: 'engine', group: 'car', create: createEngine },
  { name: 'ambience', group: 'world', create: createAmbience },
  { name: 'effects', group: 'world', create: createEffects },
  { name: 'collapse', group: 'world', create: createCollapse },
  { name: 'street', group: 'world', create: createStreetEcho },
  { name: 'tunnel', group: 'world', create: createTunnelEcho },
  { name: 'music', group: 'music', create: createMusic },
];

const TITLE_LEVEL = 0.35;
const RESULTS_LEVEL = 0.22;
const SLOW_PACE = 0.55;
const PACE_SECONDS = 0.16;
const LAST_SECONDS = 10;

/** The whole game in sound on any BaseAudioContext, driven by `now` in context time. */
export function createSoundscape(audio, bank) {
  const mixer = createMixer(audio);
  const parts = {};
  let missing = PARTS.length;
  let player = null;
  let phase = 'title';
  let runTime = 0;
  let finishedAt = -Infinity;
  let updatedAt = null;
  let secondsLeft = 0;
  let danger = 0;
  let pace = 1;
  let level = TITLE_LEVEL;

  /** Parts join in once their sounds are rendered, one per update so that no single frame has to carry them all. */
  const addPart = (now) => {
    const next = PARTS.find(({ name, group }) => !parts[name] && bank[group]);
    if (!next) return;
    parts[next.name] = next.create(audio, mixer, bank[next.group], now);
    missing -= 1;
  };

  const finish = (now, outcome) => {
    finishedAt = now;
    mixer.duck(now, 0.5, { engine: 0.6, effects: 0.6 });
    parts.music?.finish(now, outcome);
    if (outcome === 'caught') parts.collapse?.bury(now);
  };

  const followPhase = (now, run) => {
    const isNewRun = phase !== 'paused' || run.time < runTime;
    runTime = run.time;
    if (run.phase === phase) return;
    phase = run.phase;
    if (phase === 'running' && isNewRun) parts.music?.restart(now);
    if (phase === 'over') finish(now, run.outcome);
  };

  /** Slow motion after being caught drags every pitch down; then the scene fades behind the results. */
  const setScene = (now, elapsed, outcome) => {
    const isSlow = outcome === 'caught' && now - finishedAt < RULES.slowMotionSeconds;
    const ease = 1 - Math.exp(-elapsed / PACE_SECONDS);
    pace += ((isSlow ? SLOW_PACE : 1) - pace) * ease;
    let target = 1;
    if (phase === 'title') target = TITLE_LEVEL;
    if (phase === 'over' && !isSlow) target = RESULTS_LEVEL;
    level += (target - level) * ease * (target > level ? 1 : 0.2);
  };

  /** Danger is felt at once and lets go more slowly. */
  const followDanger = (elapsed, { outcome, wave }) => {
    const target = phase === 'title' || outcome === 'escaped' ? 0 : wave.proximity;
    danger = damp(danger, target, target > danger ? 6 : 1.4, elapsed);
  };

  const countDown = (now, { timer }) => {
    const left = Math.ceil(timer);
    const isNext = phase === 'running' && left < secondsLeft && left <= LAST_SECONDS;
    if (isNext) parts.music?.countDown(now, 1 - left / LAST_SECONDS);
    secondsLeft = left;
  };

  const reactions = {
    gear: (now, { gear }) => parts.engine?.shift(now, gear),
    boost: (now, { active }) => parts.engine?.boost(now, active),
    checkpoint(now) {
      mixer.duck(now, 0.5, { engine: 0.35, effects: 0.35 });
      parts.music?.checkpoint(now);
    },
  };

  return {
    applySettings: mixer.applySettings,
    /** Near silence until the next update; a hidden tab gets none. */
    hush: (now) => mixer.setPaused(now, true),

    handle(name, now, payload) {
      if (reactions[name]) reactions[name](now, payload);
      else if (player) parts.effects?.play(name, now, payload, player);
    },

    update(now, nextPlayer, run, atmosphere) {
      const elapsed = now - (updatedAt ?? now);
      updatedAt = now;
      player = nextPlayer;
      if (missing > 0) addPart(now);
      followPhase(now, run);
      mixer.setPaused(now, phase === 'paused');
      setScene(now, elapsed, run.outcome);
      followDanger(elapsed, run);
      countDown(now, run);

      parts.engine?.update(now, player, level, pace);
      parts.ambience?.update(now, player, atmosphere, level, pace);
      parts.collapse?.update(now, danger, level, pace);
      parts.street?.update(now, 1 - atmosphere.enclosed);
      parts.tunnel?.update(now, atmosphere.enclosed);
      parts.music?.update(now, elapsed, run, atmosphere.zone);
    },
  };
}
