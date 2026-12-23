import * as THREE from 'three';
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
import { sampleAtmosphere } from './world/route.js';
import { createTrack } from './world/track.js';
import { createWorld } from './world/world.js';

const MAX_FRAME_TIME = 1 / 20;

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
const game = createGame(ctx);
const hud = createHud(overlay, ctx);

const startRun = () => {
  audio.unlock();
  resetPlayer(player);
  hazards.reset();
  world.reset();
  game.start(player);
};

createScreens(overlay, {
  events,
  run: game.run,
  onStart: startRun,
  onContinue: () => game.continueRun(player),
});

const resize = () => {
  const { innerWidth: width, innerHeight: height } = window;
  ctx.camera.aspect = width / height;
  ctx.camera.updateProjectionMatrix();
  post.setSize(width, height);
};
window.addEventListener('resize', resize);
events.on('quality', resize);
resize();

const atmosphere = sampleAtmosphere(0);
let previousTime = performance.now();

renderer.setAnimationLoop((time) => {
  const elapsed = (time - previousTime) / 1000;
  previousTime = time;
  const dt = Math.min(MAX_FRAME_TIME, Math.max(0, elapsed));

  ctx.quality.update(elapsed);
  input.update(dt);
  stepPlayer(player, game.controls(input), dt, ctx);
  hazards.update(dt, player, game.run);
  game.update(dt, player);
  sampleAtmosphere(player.s, atmosphere);

  world.update(dt, player, game.run, atmosphere);
  collapseWave.update(dt, player, game.run, atmosphere);
  vehicle.update(dt, player, atmosphere);
  chaseCamera.update(dt, player, game.run, input);
  ctx.particles.update(dt, atmosphere);
  audio.update(dt, player, game.run, atmosphere);
  hud.update(dt, player, game.run, hazards.blips);
  post.render(dt, player, game.run, atmosphere);
});
