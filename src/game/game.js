import { RULES, laneCenter } from '../config.js';
import { createParking } from '../vehicle/parking.js';
import { BERTH, CHECKPOINTS, FINISH_LINE, routeProgress, stageAt } from '../world/route.js';
import { clamp } from '../core/math.js';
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
const BERTH_X = laneCenter(1);
/** Braking in m/s² when the time is up. */
const HARD = 22;
/** The car counts as arrived below this speed in m/s, or after this many seconds if something holds it up. */
const STANDING = 0.3;
const LONGEST_ARRIVAL = 9;

export function createGame({ events }) {
  const run = {
    phase: 'title',
    outcome: null,
    time: 0,
    timer: startTimer(CHECKPOINTS[0]),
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
  let restLeft = 0;
  let slowMotionLeft = 0;
  let park = null;
  let sinceFinish = 0;
  let hasArrived = false;

  const setPhase = (phase) => {
    run.phase = phase;
    events.emit('phase', { phase, outcome: run.outcome });
  };

  const setWave = (playerS, waveS) => {
    run.wave.s = waveS;
    run.wave.gap = playerS - waveS;
    run.wave.proximity = waveProximity(run.wave.gap);
  };

  const wantedWaveSpeed = (player) =>
    waveSpeed({ s: player.s, gap: run.wave.gap, difficulty: run.difficulty, lapTime, isResting: restLeft > 0 });

  const beginLap = (player) => {
    checkpointS = stageAt(player.s).end;
    Object.assign(run, { outcome: null, isRecord: false, timer: startTimer(checkpointS - player.s) });
    lapTime = 0;
    slowMotionLeft = 0;
    restLeft = 0;
    setWave(player.s, player.s - RULES.startWaveGap);
    run.wave.speed = wantedWaveSpeed(player);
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

  const finish = (outcome, player) => {
    run.outcome = outcome;
    slowMotionLeft = outcome === 'caught' ? RULES.slowMotionSeconds * RULES.slowMotionScale : 0;
    const stopS = outcome === 'escaped' ? checkpointS + BERTH - FINISH_LINE : player.s + player.speed ** 2 / (2 * HARD);
    park = createParking(stopS);
    sinceFinish = 0;
    hasArrived = false;
    recordOutcome(outcome);
    setPhase('over');
  };

  const passCheckpoint = (player) => {
    const passed = stageAt(checkpointS - 1);
    const next = stageAt(checkpointS);
    const bonus = checkpointBonus(next.end - checkpointS, run.difficulty);
    run.checkpoints += 1;
    if (next.index === 0) {
      finish('escaped', player);
      return;
    }
    run.timer += bonus;
    restLeft = Math.max(restLeft, RULES.checkpointRest);
    checkpointS = next.end;
    events.emit('checkpoint', { name: passed.leg.waypoint, bonus });
  };

  const driveWave = (player, dt) => {
    const change = wantedWaveSpeed(player) - run.wave.speed;
    run.wave.speed += clamp(change, -RULES.waveBraking * dt, RULES.waveAcceleration * dt);
    restLeft = Math.max(0, restLeft - dt);
  };

  const advanceWave = (player, dt) => {
    driveWave(player, dt);
    setWave(player.s, Math.max(run.wave.s + run.wave.speed * dt, player.s - RULES.maxWaveGap));
  };

  const overtake = (player, dt) => {
    slowMotionLeft = Math.max(0, slowMotionLeft - dt);
    run.wave.speed = player.speed + RULES.overtakeSpeed;
    const limit = Math.max(run.wave.s, player.s + RULES.overtakeDepth);
    setWave(player.s, Math.min(limit, run.wave.s + run.wave.speed * dt));
  };

  /** The collapse stays where it was when the car crossed the finish line. */
  const arrive = (player, dt) => {
    setWave(player.s, run.wave.s);
    sinceFinish += dt;
    if (hasArrived || (player.speed > STANDING && sinceFinish < LONGEST_ARRIVAL)) return;
    hasArrived = true;
    events.emit('arrive');
  };

  const coast = (player, dt) => {
    driveWave(player, dt);
    const limit = Math.max(run.wave.s, player.s - RULES.wavePanicGap / 4);
    setWave(player.s, Math.min(limit, run.wave.s + run.wave.speed * dt));
  };

  const updateRunning = (player, dt) => {
    run.time += dt;
    lapTime += dt;
    run.timer = Math.max(0, run.timer - dt);
    run.distance = player.s - startS;
    run.progress = routeProgress(player.s);
    run.difficulty = difficultyAt(run.distance);
    advanceWave(player, dt);
    if (player.s >= checkpointS) passCheckpoint(player);
    if (run.phase !== 'running') return;
    if (run.wave.gap <= 0) finish('caught', player);
    else if (run.timer <= 0) finish('timeout', player);
  };

  const togglePause = () => {
    if (run.phase === 'running') setPhase('paused');
    else if (run.phase === 'paused') setPhase('running');
  };

  events.on('impact', ({ heavy }) => {
    if (!heavy || run.phase !== 'running') return;
    run.crashes += 1;
    restLeft = Math.max(restLeft, RULES.crashRest);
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

    /** What drives the car: the player, or after the run the parking, which keeps to the open lane at `openX`. */
    controls(input, player, openX) {
      if (run.phase === 'running') return input;
      if (run.phase !== 'over' || run.outcome === 'caught') return NEUTRAL_CONTROLS;
      return park(player, run.outcome === 'escaped' ? BERTH_X : openX);
    },

    update(dt, player) {
      if (run.phase === 'running') updateRunning(player, dt);
      else if (run.phase !== 'over') return;
      else if (run.outcome === 'caught') overtake(player, dt);
      else if (run.outcome === 'escaped') arrive(player, dt);
      else coast(player, dt);
    },
  };
}
