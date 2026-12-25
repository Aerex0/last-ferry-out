import * as THREE from 'three';
import { damp, lerp, smoothstep } from '../core/math.js';
import { sampleAtmosphere, zoneAt } from '../world/route.js';
import { createDustLight } from './dustLight.js';
import { createWaveCloud } from './waveCloud.js';
import { createWavePuffs } from './wavePuffs.js';
import { createWaveRubble } from './waveRubble.js';
import { veilFragment, veilVertex } from './waveShaders.js';

/** Something blows up inside the cloud every so often: seconds between two flashes, and how fast one fades. */
const FLASH = { every: [0.5, 2.6], fade: 5, across: 34, high: 26, reach: [7, 16] };

const shader = (uniforms, vertexShader, fragmentShader, extra) =>
  new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    ...extra,
  });

/** The dust and debris front chasing the player, drawn at run.wave.s. */
export function createCollapseWave(ctx) {
  const { scene, track, camera, particles } = ctx;
  const dustLight = createDustLight();
  const uniforms = {
    ...dustLight.uniforms,
    noise: { value: particles.noise },
    squeeze: { value: 0 },
    seaward: { value: 0 },
    sunward: { value: new THREE.Vector3() },
    flash: { value: new THREE.Vector4(0, 0, 1, 0) },
    dustDark: { value: new THREE.Color() },
    dustLight: { value: new THREE.Color() },
  };
  const veilUniforms = { ...uniforms, strength: { value: 0 } };

  const cloud = createWaveCloud(uniforms);
  const puffs = createWavePuffs(ctx, uniforms);
  const rubble = createWaveRubble(ctx);
  const veil = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    shader(veilUniforms, veilVertex, veilFragment, { depthTest: false }),
  );
  veil.frustumCulled = false;
  veil.renderOrder = 20;
  scene.add(cloud, puffs.mesh, veil);

  const position = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const waveAir = {};
  let untilFlash = 0;

  const light = ({ sunAzimuth, sunElevation }) => {
    const { sunLight, skyLight } = uniforms;
    const turned = sunAzimuth + cloud.rotation.y;
    uniforms.sunward.value.set(Math.sin(turned) * Math.cos(sunElevation), Math.sin(sunElevation), -Math.cos(turned) * Math.cos(sunElevation));
    uniforms.dustDark.value.copy(uniforms.dust.value).multiply(skyLight.value).multiplyScalar(0.18);
    uniforms.dustLight.value.copy(sunLight.value).multiplyScalar(0.12).add(skyLight.value).multiply(uniforms.dust.value).multiplyScalar(0.6);
  };

  /** The cloud fills the tunnel like a plug and bursts out of its mouth; towards the sea it runs out over the water. */
  const fitZone = (waveS, zone, dt) => {
    uniforms.squeeze.value = smoothstep(0.42, 0.52, sampleAtmosphere(waveS, waveAir).enclosed);
    uniforms.seaward.value = damp(uniforms.seaward.value, zone === 'boulevard' || zone === 'harbor' ? 1 : 0, 2, dt);
  };

  const flicker = (dt) => {
    const flash = uniforms.flash.value;
    flash.w *= Math.exp(-FLASH.fade * dt);
    untilFlash -= dt;
    if (untilFlash > 0) return;
    untilFlash = lerp(...FLASH.every, Math.random());
    const narrow = 1 - 0.7 * uniforms.squeeze.value;
    flash.set((Math.random() - 0.5) * FLASH.across * narrow, 2 + Math.random() * FLASH.high * narrow, lerp(...FLASH.reach, Math.random()) * narrow, 1);
  };

  const inView = (waveS) => {
    track.toWorld(waveS, 0, 6, position).sub(camera.position);
    camera.getWorldDirection(forward);
    return position.length() < 25 || forward.dot(position.normalize()) > -0.15;
  };

  return {
    update(dt, player, run, atmosphere) {
      const { wave } = run;
      const zone = zoneAt(wave.s);
      dustLight.update(dt, zone, atmosphere);
      fitZone(wave.s, zone, dt);
      light(atmosphere);
      const time = uniforms.time.value;
      flicker(dt);

      const visible = inView(wave.s);
      cloud.visible = visible;
      if (visible) {
        track.toWorld(wave.s, 0, 0, cloud.position);
        cloud.rotation.y = track.yaw(wave.s);
      }
      rubble.update(player, run, time, atmosphere, visible);
      puffs.update(player, wave, time, atmosphere.enclosed, visible);

      veilUniforms.strength.value = run.phase === 'running' ? smoothstep(0.4, 1, wave.proximity) : 0;
      veil.visible = veilUniforms.strength.value > 0;
    },
  };
}
