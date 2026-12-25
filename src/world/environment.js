import * as THREE from 'three';
import { SKY_PHOTO_PARS } from './photos/skyPhotos.js';
import { LEGS, legAt, sampleAtmosphere } from './route.js';

const FADE_DISTANCE = 70;

/** The street that hides part of the sky: metres to the fronts on either side and how high they are, in linear colour. */
const STREETS = {
  downtown: { half: 15, low: 9, high: 46, wall: [0.13, 0.125, 0.12] },
  tunnel: { half: 9.2, low: 90, high: 90, wall: [0.1, 0.1, 0.09] },
  boulevard: { half: 18, low: 4, high: 20, wall: [0.2, 0.145, 0.095] },
  harbor: { half: 26, low: 0, high: 11, wall: [0.075, 0.055, 0.05] },
};
const TUNNEL_EXPOSURE = 0.07;

const FRAGMENT = `
uniform sampler2D uPhoto;
uniform vec2 uPhotoSun;
uniform float uExposure;
uniform vec3 uTint;
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uFog;
uniform float uFogDensity;
uniform vec4 uStreet;
uniform vec3 uWall;
uniform float uLamps;
varying vec3 vRay;
${SKY_PHOTO_PARS}

void main() {
  vec3 ray = normalize(vRay);
  vec3 colour = mix(uHorizon, uTop, smoothstep(0.0, 0.6, ray.y));
  if (uExposure > 0.0) colour = min(skyPhoto(uPhoto, ray, uPhotoSun) * uTint * uExposure, vec3(9.0));

  float toWall = uStreet.x / max(abs(ray.x), 0.001);
  float along = ray.z * toWall;
  float block = floor(along / 19.0) + (ray.x > 0.0 ? 57.0 : 0.0);
  float front = mix(uStreet.y, uStreet.z, fract(sin(block * 12.99) * 43758.5));
  float wall = (1.0 - uLamps) * smoothstep(0.6, -0.6, ray.y * toWall - front);
  float clear = exp(-pow(toWall * uFogDensity, 2.0));
  colour = mix(colour, mix(uFog, uWall * (0.8 + 0.4 * fract(block * 0.37)), clear), wall);

  vec2 roof = ray.xz * 5.8 / max(ray.y, 0.001);
  float lamp = smoothstep(0.35, 0.15, abs(abs(roof.x) - 5.4)) * step(0.45, fract(roof.y / 8.0)) * smoothstep(60.0, 20.0, abs(roof.y));
  colour += uLamps * lamp * step(0.0, ray.y) * vec3(9.0, 13.0, 12.0);

  vec3 ground = uFog * mix(0.22, 1.0, exp(-20.0 * max(-ray.y, 0.0)));
  gl_FragColor = vec4(mix(ground, colour, smoothstep(-0.02, 0.02, ray.y)), 1.0);
}`;

function createProbe() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uPhoto: { value: null }, uPhotoSun: { value: new THREE.Vector2() }, uExposure: { value: 0 }, uTint: { value: new THREE.Color() },
      uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
      uFog: { value: new THREE.Color() }, uFogDensity: { value: 0 },
      uStreet: { value: new THREE.Vector4() }, uWall: { value: new THREE.Color() }, uLamps: { value: 0 },
    },
    vertexShader: 'varying vec3 vRay; void main() { vRay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: FRAGMENT,
  });
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), material));

  /** Puts the probe in the middle of a zone's street, under its photo or, before that has arrived, under a plain sky. */
  const stage = (zone, look, photo) => {
    const { half, low, high, wall } = STREETS[zone];
    const isTunnel = zone === 'tunnel';
    const { uniforms } = material;
    uniforms.uPhoto.value = photo.lighting;
    uniforms.uPhotoSun.value.set(isTunnel ? 0 : look.sunAzimuth, isTunnel ? 0 : photo.liftTo(look.sunElevation));
    uniforms.uExposure.value = photo.hasArrived ? (isTunnel ? TUNNEL_EXPOSURE : look.skyExposure) : 0;
    uniforms.uTint.value.fromArray(look.skyTint);
    uniforms.uTop.value.fromArray(look.skyTop);
    uniforms.uHorizon.value.fromArray(look.skyHorizon);
    uniforms.uFog.value.fromArray(look.fogColor);
    uniforms.uFogDensity.value = look.fogDensity;
    uniforms.uStreet.value.set(half, low, high, 0);
    uniforms.uWall.value.fromArray(wall);
    uniforms.uLamps.value = isTunnel ? 1 : 0;
    return scene;
  };
  return { stage };
}

/** One prefiltered street under the sky per zone, swapped under a brief dip in strength and made again when its photo arrives. */
export function createEnvironment({ renderer, scene }, photos) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const probe = createProbe();
  const maps = {};
  const light = (zone, look) => {
    maps[zone]?.dispose();
    maps[zone] = pmrem.fromScene(probe.stage(zone, look, photos[zone]), 0.02);
    maps[zone].isFinal = photos[zone].hasArrived;
  };
  const looks = {};
  let start = 0;
  for (const { zone, length } of LEGS) {
    looks[zone] = sampleAtmosphere(start + length / 2);
    light(zone, looks[zone]);
    start += length;
  }

  const relight = () => {
    const zone = Object.keys(maps).find((name) => photos[name].hasArrived && !maps[name].isFinal);
    if (zone) light(zone, looks[zone]);
  };

  const update = (s, atmosphere) => {
    relight();
    const leg = legAt(s);
    const edge = Math.min(leg.end - s, leg.start ? s - leg.start : FADE_DISTANCE);
    scene.environment = maps[atmosphere.zone].texture;
    scene.environmentIntensity = (0.35 + 0.65 * Math.min(1, edge / FADE_DISTANCE)) * (0.35 + atmosphere.ambient * 0.8);
  };

  update(0, sampleAtmosphere(0));
  return { update };
}
