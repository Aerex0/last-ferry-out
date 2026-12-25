import * as THREE from 'three';
import { createAssets } from './assets/assets.js';
import { createAudio } from './audio/audio.js';
import { createChaseCamera } from './camera/chaseCamera.js';
import { createEvents } from './core/events.js';
import { createQuality, measureRefresh } from './core/quality.js';
import { createRunView } from './core/runView.js';
import { createParticles } from './fx/particles.js';
import { createGame } from './game/game.js';
import { createCollapseWave } from './hazards/collapseWave.js';
import { createHazards } from './hazards/hazards.js';
import { createInput } from './input/input.js';
import { createPostProcessing } from './post/postProcessing.js';
import { createHud } from './ui/hud.js';
import { createLoadingScreen } from './ui/loadingScreen.js';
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
/** Seconds before a zone that failed to load is asked for again. */
const RETRY_PAUSE = 8;

const pause = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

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

measureRefresh().then(ctx.quality.setRefresh);
const loading = createLoadingScreen(document.querySelector('#loading'));
ctx.assets = createAssets(ctx);
await loading.untilLoaded(() => ctx.assets.load('downtown', loading.showProgress));

/** Until its assets are here, the world shows a zone in plain colours. */
const loadLater = async (zone) => {
  try {
    await ctx.assets.load(zone);
    events.emit('zoneAssets', { zone });
  } catch (error) {
    console.warn(error);
    await pause(RETRY_PAUSE);
    await loadLater(zone);
  }
};
LATER_ZONES.forEach(loadLater);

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
const runView = createRunView(game.run);
const hud = createHud(overlay, ctx);

const remember = () => {
  playerView.remember();
  runView.remember();
};

const startRun = () => {
  audio.unlock();
  resetPlayer(player, ctx.track);
  hazards.reset();
  world.reset();
  game.start(player);
  remember();
};

createScreens(overlay, {
  events,
  run: game.run,
  onStart: startRun,
  onContinue: () => {
    game.continueRun(player);
    runView.remember();
  },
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
canvas.addEventListener('webglcontextrestored', () => location.reload());
resize();

const atmosphere = sampleAtmosphere(0);
let accumulator = 0;

const stepGame = () => {
  remember();
  stepPlayer(player, game.controls(input, player, hazards.openX), FIXED_STEP, ctx);
  hazards.update(FIXED_STEP, player, game.run);
  game.update(FIXED_STEP, player);
};

const render = (dt) => {
  const run = runView.view;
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

/** Draws everything that is out of sight for now as well; only then are the shaders of its shadow built and its textures sent. */
const drawEverything = () => {
  const changed = [];
  ctx.scene.traverse((object) => {
    if (object.isLight) return;
    const { visible, frustumCulled, castShadow } = object;
    changed.push({ object, before: { visible, frustumCulled, castShadow } });
    Object.assign(object, { visible: true, frustumCulled: false, castShadow: castShadow || Boolean(object.customDepthMaterial) });
  });
  post.render(0, view, runView.view, atmosphere);
  for (const { object, before } of changed) Object.assign(object, before);
};

/** Draws the title behind the loading screen; every shader must be ready and used once before play, or driving would stutter. */
const warmUp = async () => {
  const { programs } = renderer.info;
  world.update(0, view, game.run, atmosphere);
  while (!programs.every((program) => program.isReady())) await pause(0.03);
  render(0);
  drawEverything();
  render(0);
  for (const program of programs) program.getUniforms();
};

await warmUp();
loading.finish();

let previousTime = performance.now();
renderer.setAnimationLoop((time) => {
  const elapsed = Math.max(0, (time - previousTime) / 1000);
  previousTime = Math.max(previousTime, time);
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
  runView.update(accumulator / FIXED_STEP);
  render(dt);
});
