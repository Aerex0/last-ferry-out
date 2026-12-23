import * as THREE from 'three';
import { createChunks } from './chunks.js';
import { createCollapseDust } from './collapseDust.js';
import { detailFor } from './detailLevel.js';
import { createEnvironment } from './environment.js';
import { createFireLights } from './fireLights.js';
import { createGrainTexture } from './grain.js';
import { aimFogGlow, installHeightFog } from './heightFog.js';
import { createInstancePool } from './instancePool.js';
import { createBillboardMaterials } from './billboards.js';
import { createFacadeMaterials } from './buildings/facadeMaterial.js';
import { createFacadeTexture } from './buildings/facadeTexture.js';
import { createClothMaterials, createContactMaterial, createPalmMaterial, createPropMaterials, createSignMaterial } from './materials.js';
import { createMoments } from './moments/moments.js';
import { createReflection } from './reflection.js';
import { createRoad } from './road.js';
import { createGiantMaterials } from './landmarks/giantMaterials.js';
import { createLandmarks } from './landmarks/landmarks.js';
import { createLighting } from './lighting.js';
import { installShadowFilter } from './shadowFilter.js';
import { createSky } from './sky.js';
import { createNoiseTexture, createRippleTexture, createSignTexture, SIGN_ROWS } from './textures.js';
import { createTunnelShell } from './tunnelShell.js';
import { createWeather } from './weather.js';

const createUniforms = (detail) => ({
  uTime: { value: 0 },
  uWaveS: { value: -1000 },
  uPlayerS: { value: 0 },
  uNoise: { value: createNoiseTexture(detail.anisotropy) },
  uRipple: { value: createRippleTexture(detail.anisotropy) },
  uFacades: { value: createFacadeTexture(detail) },
  uGrain: { value: createGrainTexture(512 * detail.textureScale, detail.anisotropy) },
  uSharp: { value: detail.sharp },
  uReflection: { value: null },
  uReflectionMatrix: { value: new THREE.Matrix4() },
  uHasReflection: { value: 0 },
  uWetness: { value: 0 },
});

function createMaterials(uniforms, detail) {
  return {
    ...createFacadeMaterials(uniforms),
    ...createClothMaterials(uniforms),
    contact: createContactMaterial(),
    palm: createPalmMaterial(uniforms),
    sign: createSignMaterial(uniforms, createSignTexture(detail), SIGN_ROWS),
    ...createPropMaterials(uniforms),
    ...createBillboardMaterials(uniforms),
  };
}

export function createWorld(ctx) {
  const { renderer, scene, camera, track, quality } = ctx;
  installHeightFog();
  installShadowFilter();
  renderer.shadowMap.enabled = true;
  scene.fog = new THREE.FogExp2();

  const detail = detailFor(quality.settings);
  const uniforms = createUniforms(detail);
  const assets = { uniforms, materials: createMaterials(uniforms, detail) };
  const road = createRoad(track, uniforms);
  const shell = createTunnelShell(track, uniforms);
  scene.add(road.mesh, shell.mesh);

  const chunks = createChunks(ctx, createInstancePool(scene, camera), [road, shell], assets);
  const giants = createGiantMaterials(uniforms);
  const landmarks = createLandmarks(ctx, giants);
  const moments = createMoments(ctx, giants);
  const reflection = createReflection(ctx, road.mesh, uniforms);
  const sky = createSky(ctx, uniforms);
  const environment = createEnvironment(ctx);
  const lighting = createLighting(ctx);
  const weather = createWeather(ctx, uniforms);
  const fireLights = createFireLights(scene, chunks.fires, detail.fireLights);
  const collapseDust = createCollapseDust(ctx, chunks.buildings);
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
      uniforms.uTime.value = (uniforms.uTime.value + dt) % 3600;
      uniforms.uPlayerS.value = player.s;
      uniforms.uWaveS.value = run.phase === 'title' ? -1000 : run.wave.s;
      uniforms.uSharp.value = detailFor(quality.settings).sharp;
      uniforms.uWetness.value = atmosphere.wetness;
      if (needsFill) chunks.fill(player.s);
      else chunks.update(player.s);
      needsFill = false;

      applyFog(atmosphere);
      lighting.update(player, atmosphere);
      aimFogGlow(lighting.sunDirection, atmosphere);
      sky.update(player, atmosphere, lighting.sunDirection);
      environment.update(player.s, atmosphere);
      weather.update(player, atmosphere);
      road.follow(player.s);
      shell.follow(player.s);
      landmarks.update(player.s, atmosphere);
      moments.update(dt, player.s, atmosphere);
      reflection.update(atmosphere.wetness);
      fireLights.update(player.s, uniforms.uTime.value);
      collapseDust.update(dt, player.s, run);

      if (needsWarmUp) warmUp();
      needsWarmUp = false;
    },

    reset() {
      needsFill = true;
    },
  };
}
