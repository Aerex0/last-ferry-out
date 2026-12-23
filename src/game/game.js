import { RULES } from '../config.js';
import { LAP_LENGTH, LEGS, legAt } from '../world/route.js';
import { checkpointBonus, difficultyAt, startTimer, waveProximity, waveSpeed } from './difficulty.js';
import { loadRecords, saveRecords } from './records.js';

const NEUTRAL_CONTROLS = Object.freeze({
  steer: 0,
  throttle: 0,
  brake: 0,
  handbrake: false,
  boost: false,
  lookBack: false,
});
const MAX_DAMAGE = 3;

export function createGame({ events }) {
  const run = {
    phase: 'title',
    outcome: null,
    time: 0,
    timer: startTimer(),
    distance: 0,
    progress: 0,
    checkpoints: 0,
    crashes: 0,
    damage: 0,
    ...loadRecords(),
    isRecord: false,
    difficulty: 0,
    wave: { s: -RULES.startWaveGap, speed: 0, gap: RULES.startWaveGap, proximity: 0 },
  };
  let startS = 0;
  let lapTime = 0;
  let checkpointS = 0;
  let slowMotionLeft = 0;

  const setPhase = (phase) => {
    run.phase = phase;
    events.emit('phase', { phase, outcome: run.outcome });
  };

  const setWave = (playerS, waveS) => {
    run.wave.s = waveS;
    run.wave.gap = playerS - waveS;
    run.wave.proximity = waveProximity(run.wave.gap);
  };

  const beginLap = (player) => {
    Object.assign(run, { outcome: null, isRecord: false, timer: startTimer() });
    lapTime = 0;
    slowMotionLeft = 0;
    run.wave.speed = 0;
    setWave(player.s, player.s - RULES.startWaveGap);
    checkpointS = legAt(player.s).end;
    setPhase('running');
  };

  const recordOutcome = (outcome) => {
    if (outcome === 'escaped') {
      run.isRecord = run.bestTime === null || lapTime < run.bestTime;
      if (run.isRecord) run.bestTime = lapTime;
    } else {
      run.isRecord = run.distance > run.bestDistance;
    }
    run.bestDistance = Math.max(run.bestDistance, run.distance);
    saveRecords(run);
  };

  const finish = (outcome) => {
    run.outcome = outcome;
    slowMotionLeft = outcome === 'caught' ? RULES.slowMotionSeconds * RULES.slowMotionScale : 0;
    recordOutcome(outcome);
    setPhase('over');
  };

  const passCheckpoint = (player) => {
    const passed = legAt(checkpointS - 1).leg;
    const next = legAt(checkpointS);
    const bonus = checkpointBonus(next.leg.length, run.difficulty);
    run.checkpoints += 1;
    run.timer += bonus;
    checkpointS = next.end;
    setWave(player.s, Math.max(run.wave.s - RULES.checkpointPush, player.s - RULES.maxWaveGap));
    events.emit('checkpoint', { name: passed.waypoint, bonus });
    if (passed === LEGS[LEGS.length - 1]) finish('escaped');
  };

  const advanceWave = (player, dt) => {
    run.wave.speed = waveSpeed(run.wave.gap, run.difficulty, lapTime);
    setWave(player.s, Math.max(run.wave.s + run.wave.speed * dt, player.s - RULES.maxWaveGap));
  };

  const overtake = (player, dt) => {
    slowMotionLeft = Math.max(0, slowMotionLeft - dt);
    run.wave.speed = player.speed + RULES.overtakeSpeed;
    const limit = Math.max(run.wave.s, player.s + RULES.overtakeDepth);
    setWave(player.s, Math.min(limit, run.wave.s + run.wave.speed * dt));
  };

  const coast = (player, dt) => {
    if (run.outcome === 'escaped') return;
    run.wave.speed = waveSpeed(run.wave.gap, run.difficulty, lapTime);
    const limit = Math.max(run.wave.s, player.s - RULES.wavePanicGap / 4);
    setWave(player.s, Math.min(limit, run.wave.s + run.wave.speed * dt));
  };

  const updateRunning = (player, dt) => {
    run.time += dt;
    lapTime += dt;
    run.timer = Math.max(0, run.timer - dt);
    run.distance = player.s - startS;
    run.progress = (Math.max(0, player.s) % LAP_LENGTH) / LAP_LENGTH;
    run.difficulty = difficultyAt(run.distance);
    advanceWave(player, dt);
    if (player.s >= checkpointS) passCheckpoint(player);
    if (run.phase !== 'running') return;
    if (run.wave.gap <= 0) finish('caught');
    else if (run.timer <= 0) finish('timeout');
  };

  const togglePause = () => {
    if (run.phase === 'running') setPhase('paused');
    else if (run.phase === 'paused') setPhase('running');
  };

  events.on('impact', ({ heavy }) => {
    if (!heavy || run.phase !== 'running') return;
    run.crashes += 1;
    run.damage = Math.min(MAX_DAMAGE, run.crashes);
  });
  events.on('togglePause', togglePause);

  return {
    run,
    togglePause,

    /** Multiplier for the frame time: 0 paused, below 1 while the wave overtakes the car. */
    get timeScale() {
      if (run.phase === 'paused') return 0;
      return slowMotionLeft > 0 ? RULES.slowMotionScale : 1;
    },

    start(player) {
      startS = player.s;
      Object.assign(run, { time: 0, distance: 0, progress: 0, checkpoints: 0, crashes: 0, damage: 0, difficulty: 0 });
      beginLap(player);
    },

    continueRun(player) {
      if (run.outcome === 'escaped') beginLap(player);
    },

    controls: (input) => (run.phase === 'running' ? input : NEUTRAL_CONTROLS),

    update(dt, player) {
      if (run.phase === 'running') updateRunning(player, dt);
      else if (run.phase !== 'over') return;
      else if (run.outcome === 'caught') overtake(player, dt);
      else coast(player, dt);
    },
  };
}
