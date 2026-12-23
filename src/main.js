import * as THREE from 'three';
import { createAssets } from './assets/assets.js';
import { createAudio } from './audio/audio.js';
import { createChaseCamera } from './camera/chaseCamera.js';
import { createEvents } from './core/events.js';
import { createQuality } from './core/quality.js';
import { createParticles } from './fx/particles.js';
import { createGame } from './game/game.js';
import { createCollapseWave } from './hazards/collapseWave.js';
import { createHazards } from './hazards/hazards.js';
import { createInput } from './input/input.js';
import { createPostProcessing } from './post/postProcessing.js';
import { createHud } from './ui/hud.js';
import { createScreens } from './ui/screens.js';
import { createVehicle } from './vehicle/vehicle.js';
import { createPlayer, resetPlayer, stepPlayer } from './vehicle/physics.js';
import { createPlayerView } from './vehicle/playerView.js';
import { sampleAtmosphere } from './world/route.js';
import { createTrack } from './world/track.js';
import { createWorld } from './world/world.js';

const LATER_ZONES = ['tunnel', 'boulevard', 'harbor'];
const FIXED_STEP = 1 / 60;
const MAX_FRAME_TIME = 0.1;

const canvas = document.querySelector('#view');
const overlay = document.querySelector('#overlay');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const events = createEvents();
const ctx = {
  renderer,
  events,
  scene: new THREE.Scene(),
  camera: new THREE.PerspectiveCamera(62, 1, 0.3, 900),
  track: createTrack(),
  quality: createQuality({ renderer, events }),
};

ctx.assets = createAssets(ctx);
await ctx.assets.load('downtown');

ctx.particles = createParticles(ctx);
const world = createWorld(ctx);
const vehicle = createVehicle(ctx);
const hazards = createHazards(ctx);
const collapseWave = createCollapseWave(ctx);
const chaseCamera = createChaseCamera(ctx);
const post = createPostProcessing(ctx);
const audio = createAudio(ctx);
const input = createInput(canvas);
const player = createPlayer();
const playerView = createPlayerView(player);
const { view } = playerView;
const game = createGame(ctx);
const hud = createHud(overlay, ctx);

const startRun = () => {
  audio.unlock();
  resetPlayer(player, ctx.track);
  hazards.reset();
  world.reset();
  game.start(player);
  playerView.remember();
};

createScreens(overlay, {
  events,
  run: game.run,
  onStart: startRun,
  onContinue: () => game.continueRun(player),
});

const resize = () => {
  const { clientWidth: width, clientHeight: height } = canvas;
  if (width === 0 || height === 0) return;
  ctx.camera.aspect = width / height;
  ctx.camera.updateProjectionMatrix();
  post.setSize(width, height);
};
new ResizeObserver(resize).observe(canvas);
events.on('quality', resize);
resize();

for (const zone of LATER_ZONES) ctx.assets.load(zone).then(() => events.emit('zoneAssets', { zone }));

const atmosphere = sampleAtmosphere(0);
let previousTime = performance.now();
let accumulator = 0;

const stepGame = () => {
  playerView.remember();
  stepPlayer(player, game.controls(input), FIXED_STEP, ctx);
  hazards.update(FIXED_STEP, player, game.run);
  game.update(FIXED_STEP, player);
};

const render = (dt) => {
  const { run } = game;
  sampleAtmosphere(view.s, atmosphere);
  world.update(dt, view, run, atmosphere);
  collapseWave.update(dt, view, run, atmosphere);
  hazards.draw(dt, view, run);
  vehicle.update(dt, view, atmosphere);
  chaseCamera.update(dt, view, run, input);
  ctx.particles.update(dt, atmosphere);
  audio.update(dt, view, run, atmosphere);
  hud.update(dt, view, run, hazards.blips);
  post.render(dt, view, run, atmosphere);
};

renderer.setAnimationLoop((time) => {
  const elapsed = Math.max(0, (time - previousTime) / 1000);
  previousTime = time;
  ctx.quality.update(elapsed);
  const frameTime = Math.min(MAX_FRAME_TIME, elapsed);
  input.update(frameTime);

  const dt = frameTime * (game.timeScale ?? 1);
  accumulator += dt;
  while (accumulator >= FIXED_STEP) {
    stepGame();
    accumulator -= FIXED_STEP;
  }
  playerView.update(accumulator / FIXED_STEP);
  render(dt);
});
