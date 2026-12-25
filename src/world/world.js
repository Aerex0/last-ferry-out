import * as THREE from 'three';
import { CHASE_CAMERA } from '../config.js';
import { createBrokenGround } from '../hazards/brokenGround.js';
import { createSinkingProps } from '../hazards/sinkingProps.js';
import { createChunks } from './chunks.js';
import { createBursts } from './bursts.js';
import { SLOT_COUNT, UNTOUCHED } from './buildings/burstMotion.js';
import { createCollapseDust } from './collapseDust.js';
import { detailFor } from './detailLevel.js';
import { createEnvironment } from './environment.js';
import { createFireLights } from './fireLights.js';
import { aimFogGlow, installHeightFog } from './heightFog.js';
import { createInstancePool } from './instancePool.js';
import { createBillboardMaterials } from './billboards.js';
import { createFacadeMaterials } from './buildings/facadeMaterial.js';
import { createBoardTexture } from './buildings/shopfronts.js';
import { createClothMaterials, createContactMaterial, createPropMaterial, createSignMaterial, createSpillMaterial, createTubesMaterial } from './materials.js';
import { createMoments } from './moments/moments.js';
import { createArrivals } from './photos/arrivals.js';
import { createPhotoStacks } from './photos/photoStacks.js';
import { createScannedModels } from './photos/scannedModels.js';
import { createSkyPhotos } from './photos/skyPhotos.js';
import { createPosterMaterial } from './posters.js';
import { createReflection } from './reflection.js';
import { createRoad } from './road.js';
import { createHill } from './hill/hill.js';
import { createGiantMaterials } from './landmarks/giantMaterials.js';
import { createLandmarks } from './landmarks/landmarks.js';
import { createLeafMaterials } from './leaves.js';
import { createLighting } from './lighting.js';
import { installShadowFilter } from './shadowFilter.js';
import { createSky } from './sky.js';
import { createNoiseTexture, createRippleTexture, createSignTexture, SIGN_ROWS } from './textures.js';
import { createBays } from './tunnel/bays.js';
import { createTunnelPicture } from './tunnel/course.js';
import { createCut } from './tunnel/cut.js';
import { createExitLight } from './tunnel/exitLight.js';
import { createHoles } from './tunnel/holes.js';
import { createTunnelLife } from './tunnel/life.js';
import { createSmokeLayer } from './tunnel/smokeLayer.js';
import { createWaterMaterial } from './tunnel/water.js';
import { createShellMaterial, createTunnelShell } from './tunnelShell.js';
import { createWeather } from './weather.js';

const createUniforms = (detail, photos) => ({
  ...photos.uniforms,
  uTime: { value: 0 },
  uWaveS: { value: -1000 },
  uPlayerS: { value: 0 },
  uEyeS: { value: 0 },
  uBursts: { value: Array.from({ length: SLOT_COUNT / 4 }, () => new THREE.Vector4().setScalar(UNTOUCHED)) },
  uNoise: { value: createNoiseTexture(detail.anisotropy) },
  uRipple: { value: createRippleTexture(detail.anisotropy) },
  uBoards: { value: createBoardTexture(detail.anisotropy) },
  uSharp: { value: detail.sharp },
  uReflection: { value: null },
  uReflectionMatrix: { value: new THREE.Matrix4() },
  uHasReflection: { value: 0 },
  uTunnel: { value: createTunnelPicture() },
  uAmbient: { value: 1 },
  uWetness: { value: 0 },
  uRain: { value: 0 },
  uDust: { value: 0 },
});

function createMaterials(uniforms, detail) {
  return {
    ...createFacadeMaterials(uniforms),
    ...createClothMaterials(uniforms),
    contact: createContactMaterial(),
    spill: createSpillMaterial(),
    sign: createSignMaterial(uniforms, createSignTexture(detail), SIGN_ROWS),
    prop: createPropMaterial(uniforms),
    tubes: createTubesMaterial(uniforms),
    shell: createShellMaterial(uniforms),
    water: createWaterMaterial(uniforms),
    poster: createPosterMaterial(uniforms, detail),
    ...createLeafMaterials(uniforms, detail),
    ...createBillboardMaterials(uniforms),
  };
}

export function createWorld(ctx) {
  const { renderer, scene, camera, track, quality, events } = ctx;
  installHeightFog();
  installShadowFilter();
  renderer.shadowMap.enabled = true;
  scene.fog = new THREE.FogExp2();

  const detail = detailFor(quality.settings);
  const arrivals = createArrivals(events);
  const photos = createPhotoStacks({ ...ctx, arrivals });
  const uniforms = createUniforms(detail, photos);
  const models = createScannedModels({ ...ctx, arrivals, uniforms });
  const assets = { uniforms, models, materials: createMaterials(uniforms, detail) };
  const brokenGround = createBrokenGround(ctx, uniforms);
  const road = createRoad(track, uniforms);
  const shell = createTunnelShell(track, uniforms, assets.materials.shell);
  scene.add(road.mesh, shell.mesh);

  const pool = createInstancePool(scene, camera);
  const chunks = createChunks(ctx, pool, [road, shell], assets);
  const sinkingProps = createSinkingProps(track, brokenGround, pool, chunks.standing);
  const giants = createGiantMaterials(uniforms);
  const landmarks = createLandmarks(ctx, giants);
  const hill = createHill(ctx, uniforms, assets.materials, giants);
  const tunnelSites = [createBays(ctx, assets.materials), createHoles(ctx, assets.materials), createCut(ctx, uniforms, assets.materials), createSmokeLayer(ctx, uniforms), createExitLight(ctx, uniforms)];
  const tunnelLife = createTunnelLife(ctx);
  const moments = createMoments(ctx, { ...giants, poster: assets.materials.poster }, models);
  const reflection = createReflection(ctx, road.mesh, uniforms);
  const skies = createSkyPhotos({ ...ctx, arrivals });
  const sky = createSky(ctx, skies.photos);
  const environment = createEnvironment(ctx, skies.photos);
  const lighting = createLighting(ctx);
  const weather = createWeather(ctx, uniforms);
  const fireLights = createFireLights(scene, chunks.fires, detail.fireLights);
  const collapseDust = createCollapseDust(ctx, chunks.buildings);
  const bursts = createBursts(ctx, chunks.buildings, uniforms.uBursts.value);
  let needsFill = true;
  let needsWarmUp = true;

  // Deferred to the first frame so that other modules' lights and materials exist.
  const warmUp = () => {
    scene.traverse((object) => object.isLight && object.layers.enable(1));
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(reflection.target);
    renderer.compile(scene, camera);
    renderer.setRenderTarget(previous);
  };

  const applyFog = (atmosphere) => {
    scene.fog.color.fromArray(atmosphere.fogColor);
    scene.fog.density = atmosphere.fogDensity;
  };

  return {
    update(dt, player, run, atmosphere) {
      arrivals.runNext();
      photos.fade(dt);
      skies.fade(dt);
      uniforms.uTime.value = (uniforms.uTime.value + dt) % 3600;
      uniforms.uPlayerS.value = player.s;
      uniforms.uEyeS.value = player.s - CHASE_CAMERA.distance[1];
      uniforms.uWaveS.value = run.phase === 'title' ? -1000 : run.wave.s;
      uniforms.uSharp.value = detailFor(quality.settings).sharp;
      uniforms.uAmbient.value = atmosphere.ambient;
      uniforms.uWetness.value = atmosphere.wetness;
      uniforms.uRain.value = atmosphere.rain;
      uniforms.uDust.value = atmosphere.dust * (1 - atmosphere.wetness);
      if (needsFill) chunks.fill(player.s);
      else chunks.update(player.s);
      needsFill = false;

      applyFog(atmosphere);
      lighting.update(player, atmosphere);
      aimFogGlow(lighting.sunDirection, atmosphere);
      sky.update(player, atmosphere, lighting.sunDirection);
      environment.update(player.s, atmosphere);
      weather.update(player, atmosphere);
      brokenGround.update(dt, player, run, atmosphere);
      sinkingProps.update(player.s);
      road.follow(player.s);
      shell.follow(player.s);
      landmarks.update(player.s, atmosphere);
      hill.update(player.s);
      for (const site of tunnelSites) site.update(player.s);
      tunnelLife.update(dt, player.s);
      moments.update(dt, player.s, atmosphere);
      reflection.update(atmosphere.wetness);
      fireLights.update(player.s, uniforms.uTime.value);
      collapseDust.update(dt, player.s, run);
      bursts.update(dt, player, run);

      if (needsWarmUp) warmUp();
      needsWarmUp = false;
    },

    reset() {
      needsFill = true;
      brokenGround.reset();
      sinkingProps.reset();
    },
  };
}
