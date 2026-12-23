import { RULES } from '../config.js';
import { LEGS, legAt } from '../world/route.js';
import { WAVE_MAX_GAP, checkpointBonus, difficultyAt, waveProximity, waveSpeed } from './difficulty.js';
import { loadRecords, saveRecords } from './records.js';

const NEUTRAL_CONTROLS = Object.freeze({
  steer: 0,
  throttle: 0,
  brake: 0,
  drift: false,
  boost: false,
  lookBack: false,
});
const ENGULF_GAP = 4;

export function createGame({ events }) {
  const run = {
    phase: 'title',
    outcome: null,
    time: 0,
    timer: RULES.startTimer,
    distance: 0,
    crashes: 0,
    ...loadRecords(),
    isRecord: false,
    difficulty: 0,
    wave: { s: -RULES.startWaveGap, speed: 0, gap: RULES.startWaveGap, proximity: 0 },
  };
  let startS = 0;
  let totalTime = 0;
  let checkpointS = 0;

  events.on('impact', ({ heavy }) => {
    if (heavy && run.phase === 'running') run.crashes += 1;
  });

  const setWave = (playerS, waveS) => {
    run.wave.s = waveS;
    run.wave.gap = playerS - waveS;
    run.wave.proximity = waveProximity(run.wave.gap);
  };

  const beginLap = (player) => {
    Object.assign(run, { phase: 'running', outcome: null, time: 0, crashes: 0, isRecord: false });
    run.timer = RULES.startTimer;
    run.wave.speed = 0;
    setWave(player.s, player.s - RULES.startWaveGap);
    checkpointS = legAt(player.s).end;
    events.emit('phase', { phase: run.phase, outcome: run.outcome });
  };

  const finish = (outcome) => {
    run.phase = 'over';
    run.outcome = outcome;
    if (outcome === 'escaped') {
      run.isRecord = run.bestTime === null || run.time < run.bestTime;
      if (run.isRecord) run.bestTime = run.time;
    } else {
      run.isRecord = run.distance > run.bestDistance;
    }
    run.bestDistance = Math.max(run.bestDistance, run.distance);
    saveRecords(run);
    events.emit('phase', { phase: run.phase, outcome });
  };

  const passCheckpoint = () => {
    const passed = legAt(checkpointS - 1).leg;
    const next = legAt(checkpointS);
    const bonus = checkpointBonus(next.leg.length, run.difficulty);
    run.timer += bonus;
    checkpointS = next.end;
    events.emit('checkpoint', { name: passed.waypoint, bonus });
    if (passed === LEGS[LEGS.length - 1]) finish('escaped');
  };

  const advanceWave = (player, dt) => {
    run.wave.speed = waveSpeed(run.wave.gap, run.difficulty, run.time);
    const waveS = Math.max(run.wave.s + run.wave.speed * dt, player.s - WAVE_MAX_GAP);
    setWave(player.s, waveS);
  };

  const rollOver = (player, dt) => {
    if (run.outcome === 'escaped') run.wave.speed = 0;
    const limit = Math.max(run.wave.s, player.s - ENGULF_GAP);
    setWave(player.s, Math.min(limit, run.wave.s + run.wave.speed * dt));
  };

  const updateRunning = (player, dt) => {
    run.time += dt;
    totalTime += dt;
    run.timer = Math.max(0, run.timer - dt);
    run.distance = player.s - startS;
    run.difficulty = difficultyAt(totalTime, run.distance);
    advanceWave(player, dt);
    if (player.s >= checkpointS) passCheckpoint();
    if (run.phase !== 'running') return;
    if (run.wave.gap <= 0) finish('caught');
    else if (run.crashes >= RULES.maxCrashes) finish('wrecked');
    else if (run.timer <= 0) finish('timeout');
  };

  return {
    run,

    start(player) {
      startS = player.s;
      totalTime = 0;
      run.distance = 0;
      run.difficulty = 0;
      beginLap(player);
    },

    continueRun(player) {
      if (run.outcome === 'escaped') beginLap(player);
    },

    controls: (input) => (run.phase === 'running' ? input : NEUTRAL_CONTROLS),

    update(dt, player) {
      if (run.phase === 'running') updateRunning(player, dt);
      else if (run.phase === 'over') rollOver(player, dt);
    },
  };
}
