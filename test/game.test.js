import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAR, RULES } from '../src/config.js';
import { createEvents } from '../src/core/events.js';
import { checkpointBonus, difficultyAt, startTimer, waveSpeed } from '../src/game/difficulty.js';
import { createGame } from '../src/game/game.js';
import { LAP_LENGTH, LEGS } from '../src/world/route.js';

const DT = 1 / 60;

const setup = () => {
  const events = createEvents();
  const game = createGame({ events });
  const player = { s: 0, speed: 0 };
  const log = [];
  events.on('checkpoint', (event) => log.push(event));
  game.start(player);
  return { events, game, run: game.run, player, log };
};

const drive = ({ game, run, player }, speed, seconds = Infinity) => {
  for (let time = 0; time < seconds && run.phase === 'running'; time += DT) {
    player.speed = speed;
    player.s += speed * DT;
    game.update(DT, player);
  }
};

test('a checkpoint adds time and pushes the wave back', () => {
  const state = setup();
  drive(state, CAR.cruiseSpeed, 1);
  state.player.s = LEGS[0].length - 0.5;
  state.run.wave.s = state.player.s - 60;
  const { timer } = state.run;
  drive(state, 60, DT);
  assert.equal(state.log[0].name, LEGS[0].waypoint);
  assert.equal(state.run.checkpoints, 1);
  assert.ok(state.run.timer > timer + state.log[0].bonus - 1);
  assert.ok(state.run.wave.gap > 60 + RULES.checkpointPush - 2);
});

test('running out of timer ends in timeout', () => {
  const state = setup();
  state.run.timer = 0.05;
  drive(state, 70, 1);
  assert.equal(state.run.outcome, 'timeout');
});

test('a stopped car is caught by the wave', () => {
  const state = setup();
  drive(state, 0, 30);
  assert.equal(state.run.outcome, 'caught');
});

test('being caught plays slow motion while the wave overtakes the car', () => {
  const state = setup();
  drive(state, 0);
  assert.equal(state.game.timeScale, RULES.slowMotionScale);
  let real = 0;
  for (; state.game.timeScale < 1; real += DT) state.game.update(DT * state.game.timeScale, state.player);
  assert.ok(Math.abs(real - RULES.slowMotionSeconds) < 0.1);
  assert.ok(state.run.wave.s > state.player.s + 8);
});

test('heavy impacts count and damage stops at three, without ending the run', () => {
  const state = setup();
  state.events.emit('impact', { heavy: false });
  for (let i = 0; i < 5; i++) state.events.emit('impact', { heavy: true });
  drive(state, 70, DT);
  assert.equal(state.run.phase, 'running');
  assert.equal(state.run.crashes, 5);
  assert.equal(state.run.damage, 3);
});

test('pause freezes time and resumes without restarting the lap', () => {
  const state = setup();
  drive(state, 60, 2);
  const { time, wave } = state.run;
  const waveS = wave.s;
  state.game.togglePause();
  assert.equal(state.run.phase, 'paused');
  assert.equal(state.game.timeScale, 0);
  state.game.update(DT, state.player);
  assert.equal(state.run.time, time);
  assert.equal(wave.s, waveS);
  state.events.emit('togglePause');
  assert.equal(state.run.phase, 'running');
  assert.equal(state.game.timeScale, 1);
});

test('progress follows the route and difficulty follows distance only', () => {
  const state = setup();
  state.player.s = LAP_LENGTH / 4;
  drive(state, 0, DT);
  assert.ok(Math.abs(state.run.progress - 0.25) < 0.001);
  assert.equal(state.run.difficulty, difficultyAt(LAP_LENGTH / 4));
  assert.ok(difficultyAt(5000) > difficultyAt(500));
  assert.ok(checkpointBonus(2000, 1) < checkpointBonus(2000, 0));
});

test('continueRun keeps the distance and resets the timer and wave', () => {
  const state = setup();
  drive(state, CAR.cruiseSpeed);
  assert.equal(state.run.outcome, 'escaped');
  assert.equal(state.run.checkpoints, LEGS.length);
  assert.ok(state.run.isRecord);
  state.game.continueRun(state.player);
  assert.equal(state.run.timer, startTimer());
  assert.equal(state.run.wave.gap, RULES.startWaveGap);
  drive(state, CAR.cruiseSpeed);
  assert.ok(state.run.distance > LAP_LENGTH);
});

test('the wave surges when left far behind but never outruns a cruising car when near', () => {
  assert.ok(waveSpeed(130, 0.5, 60) > waveSpeed(80, 0.5, 60));
  assert.ok(waveSpeed(40, 0.5, 60) < CAR.cruiseSpeed);
});

test('controls are neutral once the run is over', () => {
  const { game, run } = setup();
  const input = { throttle: 1 };
  assert.equal(game.controls(input), input);
  run.phase = 'over';
  assert.equal(game.controls(input).throttle, 0);
});
