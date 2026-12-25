import * as THREE from 'three';
import { createBillowTexture } from '../fx/noiseTexture.js';
import { TUBE_LIGHT } from '../world/tunnelSection.js';

/** The colour of old dust is that of the street it is made of. */
const DUST = { downtown: 0x8f867b, tunnel: 0x857f75, boulevard: 0xa88a60, harbor: 0x75675e };
const SOOT = 0x35302c;
const TUBES = new THREE.Color(...TUBE_LIGHT);

let billows = null;

/**
 * The uniforms of DUST_LIGHT in dustShader.js, which light everything made of dust like the street around it.
 * `tones`: its colour in each zone, `shade`: how much of the sun the houses keep off it.
 */
export function createDustLight(tones = DUST, shade = 1) {
  billows ??= createBillowTexture();
  const colours = Object.fromEntries(Object.entries(tones).map(([zone, hex]) => [zone, new THREE.Color(hex)]));
  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    billows: { value: billows },
    time: { value: 0 },
    sunLight: { value: new THREE.Color() },
    skyLight: { value: new THREE.Color() },
    groundLight: { value: new THREE.Color() },
    dust: { value: colours.downtown.clone() },
    soot: { value: new THREE.Color(SOOT) },
    canyon: { value: 0 },
  };

  return {
    uniforms,

    update(dt, zone, { sunColor, sunIntensity, skyTop, groundLight, ambient, enclosed, canyon }) {
      const soft = (ambient * 2.6) / Math.PI;
      uniforms.time.value += dt;
      uniforms.canyon.value = canyon * shade;
      uniforms.sunLight.value.fromArray(sunColor).multiplyScalar((sunIntensity * (1 - enclosed)) / Math.PI);
      uniforms.skyLight.value.fromArray(skyTop).lerp(TUBES, enclosed).multiplyScalar(soft);
      uniforms.groundLight.value.fromArray(groundLight).multiplyScalar(soft);
      uniforms.dust.value.lerp(colours[zone], 1 - Math.exp(-2 * dt));
    },
  };
}
