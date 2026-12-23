import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RULES } from '../src/config.js';
import { createEvents } from '../src/core/events.js';
import { checkpointBonus, difficultyAt, waveSpeed } from '../src/game/difficulty.js';
import { createGame } from '../src/game/game.js';
import { LAP_LENGTH, LEGS } from '../src/world/route.js';

const DT = 1 / 60;

const setup = () => {
  const events = createEvents();
  const game = createGame({ events });
  const player = { s: 0 };
  const log = [];
  events.on('checkpoint', (event) => log.push(event));
  game.start(player);
  return { events, game, run: game.run, player, log };
};

const drive = ({ game, run, player }, speed, seconds = Infinity) => {
  for (let time = 0; time < seconds && run.phase === 'running'; time += DT) {
    player.s += speed * DT;
    game.update(DT, player);
  }
};

test('passing a checkpoint extends the timer', () => {
  const state = setup();
  state.player.s = LEGS[0].length - 0.5;
  const before = state.run.timer;
  drive(state, 60, 2 * DT);
  assert.equal(state.log[0].name, 'TARGET');
  assert.ok(state.run.timer > before + state.log[0].bonus - 1);
});

test('standing on the timer ends in timeout', () => {
  const state = setup();
  state.run.timer = 0.05;
  drive(state, 70, 1);
  assert.equal(state.run.outcome, 'timeout');
});

test('a stopped car is caught by the wave', () => {
  const state = setup();
  drive(state, 0, 30);
  assert.equal(state.run.outcome, 'caught');
  assert.equal(state.run.wave.proximity, 1);
});

test('too many heavy impacts wreck the car', () => {
  const state = setup();
  state.events.emit('impact', { heavy: false });
  for (let i = 0; i < RULES.maxCrashes; i++) state.events.emit('impact', { heavy: true });
  drive(state, 70, DT);
  assert.equal(state.run.outcome, 'wrecked');
  assert.equal(state.run.crashes, RULES.maxCrashes);
});

test('an average driver escapes lap one with a little time to spare', () => {
  const state = setup();
  drive(state, 0, 0);
  let speed = 0;
  while (state.run.phase === 'running') {
    speed = Math.min(66, speed + 18 * DT);
    drive(state, speed, DT);
  }
  assert.equal(state.run.outcome, 'escaped');
  assert.equal(state.run.bestTime, state.run.time);
  assert.ok(state.run.isRecord);
});

test('continueRun starts a harder lap with a fresh timer and wave', () => {
  const state = setup();
  drive(state, 75);
  const { difficulty } = state.run;
  state.game.continueRun(state.player);
  assert.equal(state.run.phase, 'running');
  assert.equal(state.run.timer, RULES.startTimer);
  assert.equal(state.run.wave.gap, RULES.startWaveGap);
  drive(state, 75, 20);
  assert.ok(state.run.difficulty > difficulty);
  assert.ok(state.run.distance > LAP_LENGTH);
  drive(state, 75);
  assert.equal(state.run.outcome, 'escaped');
});

test('the wave is rubber-banded but always slower than a clean driver', () => {
  assert.ok(waveSpeed(250, 0.5, 60) > waveSpeed(150, 0.5, 60));
  assert.ok(waveSpeed(100, 1, 600) < 75);
  assert.ok(difficultyAt(150, 9000) > difficultyAt(10, 600));
  assert.ok(checkpointBonus(2000, 1) < checkpointBonus(2000, 0));
});

test('controls are neutral once the run is over', () => {
  const { game, run } = setup();
  const input = { throttle: 1 };
  assert.equal(game.controls(input), input);
  run.phase = 'over';
  assert.equal(game.controls(input).throttle, 0);
});
