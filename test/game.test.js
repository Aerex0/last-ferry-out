import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAR, RULES } from '../src/config.js';
import { createEvents } from '../src/core/events.js';
import { checkpointBonus, difficultyAt, startTimer, waveSpeed } from '../src/game/difficulty.js';
import { createGame } from '../src/game/game.js';
import { BERTH, FINISH_LINE, LAP_LENGTH, LEGS } from '../src/world/route.js';

const DT = 1 / 60;

const setup = (s = 0) => {
  const events = createEvents();
  const game = createGame({ events });
  const player = { s, x: 0, speed: 0, throttle: 0 };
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

test('a checkpoint adds time and slows the collapse down for a while', () => {
  const state = setup();
  drive(state, CAR.cruiseSpeed, 1);
  state.player.s = LEGS[0].length - 0.5;
  state.run.wave.s = state.player.s - 60;
  const { timer } = state.run;
  drive(state, 60, DT);
  assert.equal(state.log[0].name, LEGS[0].waypoint);
  assert.equal(state.run.checkpoints, 1);
  assert.ok(state.run.timer > timer + state.log[0].bonus - 1);
  const { gap } = state.run.wave;
  drive(state, CAR.cruiseSpeed, RULES.checkpointRest);
  assert.ok(state.run.wave.gap > gap + 20, `${state.run.wave.gap - gap}`);
});

test('the collapse never leaps, not even at checkpoints, crashes and surges', () => {
  const state = setup();
  let previous = { ...state.run.wave };
  for (let step = 0; state.run.phase === 'running'; step++) {
    if (step % 700 === 699) state.events.emit('impact', { heavy: true });
    drive(state, CAR.cruiseSpeed - 1, DT);
    const { s, speed, gap } = state.run.wave;
    if (gap < RULES.maxWaveGap) assert.ok(s - previous.s <= RULES.topWaveSpeed * DT + 1e-6 && s > previous.s, `${s - previous.s}`);
    assert.ok(speed - previous.speed <= RULES.waveAcceleration * DT + 1e-6);
    assert.ok(previous.speed - speed <= RULES.waveBraking * DT + 1e-6);
    previous = { s, speed };
  }
  assert.equal(state.run.outcome, 'escaped');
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
  state.player.s = FINISH_LINE / 4;
  drive(state, 0, DT);
  assert.ok(Math.abs(state.run.progress - 0.25) < 0.001);
  assert.equal(state.run.difficulty, difficultyAt(FINISH_LINE / 4));
  assert.ok(difficultyAt(5000) > difficultyAt(500));
  assert.ok(checkpointBonus(2000, 1) < checkpointBonus(2000, 0));
});

test('continueRun keeps the distance and resets the timer and wave', () => {
  const state = setup();
  drive(state, CAR.cruiseSpeed);
  assert.equal(state.run.outcome, 'escaped');
  assert.equal(state.run.checkpoints, LEGS.length);
  assert.ok(state.run.isRecord);
  state.player.s = BERTH;
  state.game.continueRun(state.player);
  assert.equal(state.run.timer, startTimer(LAP_LENGTH + LEGS[0].length - BERTH));
  assert.equal(state.run.wave.gap, RULES.startWaveGap);
  drive(state, CAR.cruiseSpeed);
  assert.equal(state.run.outcome, 'escaped');
  assert.ok(state.run.distance > LAP_LENGTH);
});

test('the collapse surges in places, never outruns boost and lets go near the car and while it rests', () => {
  const [{ from }] = RULES.surges;
  const speedAt = (changes) => waveSpeed({ s: from - 1, gap: 90, difficulty: 0.5, lapTime: 60, isResting: false, ...changes });
  assert.ok(speedAt({ gap: 130 }) > speedAt({}));
  assert.ok(speedAt({ s: from }) > CAR.cruiseSpeed);
  assert.equal(speedAt({ s: from + LAP_LENGTH }), speedAt({ s: from }));
  assert.ok(speedAt({ gap: RULES.maxWaveGap, s: from }) < CAR.boostSpeed);
  assert.ok(speedAt({ gap: 30, difficulty: 1 }) < CAR.cruiseSpeed * 0.9);
  assert.ok(speedAt({ s: from, isResting: true }) < speedAt({}));
});

test('the finish line ends the run at once, without a checkpoint', () => {
  const state = setup(FINISH_LINE - 30);
  drive(state, CAR.cruiseSpeed);
  assert.equal(state.run.outcome, 'escaped');
  assert.ok(state.player.s < FINISH_LINE + 2);
  assert.deepEqual(state.log, []);
});

test('being caught just before the finish line stays caught, even if the car rolls across it', () => {
  const state = setup(FINISH_LINE - 5);
  const phases = [];
  state.events.on('phase', ({ phase, outcome }) => phases.push([phase, outcome]));
  state.run.wave.s = state.player.s + 1;
  drive(state, 10, DT);
  assert.equal(state.run.outcome, 'caught');
  for (let i = 0; i < 120; i++) {
    state.player.s += 10 * DT;
    state.game.update(DT, state.player);
  }
  assert.ok(state.player.s > FINISH_LINE);
  assert.deepEqual(phases, [['over', 'caught']]);
});

test('after the escape the collapse stays behind and the arrival is announced once, when the car stands', () => {
  const state = setup(FINISH_LINE - 1);
  let arrivals = 0;
  state.events.on('arrive', () => arrivals++);
  drive(state, CAR.cruiseSpeed);
  const waveS = state.run.wave.s;
  state.game.update(DT, state.player);
  assert.equal(arrivals, 0);
  state.player.speed = 0;
  for (let i = 0; i < 600; i++) state.game.update(DT, state.player);
  assert.equal(arrivals, 1);
  assert.equal(state.run.wave.s, waveS);
});

test('the player drives during the run only; after it the car parks, unless the collapse has it', () => {
  const input = { throttle: 1 };
  const escaped = setup(FINISH_LINE - 1);
  assert.equal(escaped.game.controls(input, escaped.player, 0), input);
  drive(escaped, CAR.cruiseSpeed);
  assert.notEqual(escaped.game.controls(input, escaped.player, 0), input);

  const timeout = setup();
  timeout.run.timer = 0.05;
  drive(timeout, 60);
  assert.equal(timeout.game.controls(input, timeout.player, 0).throttle, 0);
  assert.ok(timeout.game.controls(input, timeout.player, 0).brake > 0.5);

  const caught = setup();
  drive(caught, 0);
  assert.equal(caught.game.controls(input, caught.player, 0).throttle, 0);
  assert.equal(caught.game.controls(input, caught.player, 0).brake, 0);
});
