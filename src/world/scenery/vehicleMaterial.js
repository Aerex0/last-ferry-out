import * as THREE from 'three';
import { drawCars } from '../../hazards/carShader.js';
import { panelGaps } from '../../hazards/panelGaps.js';
import { useCheapReflections } from '../cheapReflections.js';
import { patchMaterial } from '../patchMaterial.js';
import { useTubeLight } from '../tubeLight.js';

/** How much higher the seats of each body stand, see carBlueprints.js. */
const LIFTS = [0, 0.03, 0.3];

/** GLSL: a number from 0 to 1 that belongs to the paint of a car, and the body that goes with it. */
const OWN_PARS = `
  float carOwn() { return fract(dot(instanceColor, vec3(91.7, 47.3, 23.9))); }
  int carBody() { float own = carOwn(); return own < 0.45 ? 0 : own < 0.8 ? 1 : 2; }`;

/** Every car carries the shapes of all bodies, so that one draw call shows them mixed. */
const BODY_PARS = `${OWN_PARS}
  attribute vec3 secondPosition;
  attribute vec3 thirdPosition;`;
const PLACE = 'vec3 carPlace = carBody() == 0 ? position : carBody() == 1 ? secondPosition : thirdPosition;';

const place = (shader, hasBodies) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${hasBodies ? BODY_PARS : OWN_PARS}`)
    .replace('#include <begin_vertex>', `${hasBodies ? PLACE : 'vec3 carPlace = position;'}\nvec3 transformed = carPlace;`);
};

const VERTEX = (hasBodies) => `
  mat4 carStand = modelMatrix * instanceMatrix;
  vCar = aCar;
  vCarPlace = carPlace;
  vCarRay = carPlace - carEye(carStand);
  vCarOwn = vec3(carOwn(), ${hasBodies ? `carBody() == 0 ? ${LIFTS[0].toFixed(2)} : carBody() == 1 ? ${LIFTS[1].toFixed(2)} : ${LIFTS[2].toFixed(2)}` : '0.0'}, 0.0);
  vCarHeight = (carStand * vec4(carPlace, 1.0)).y;
  vCarPower = aLight.x * (aPower < 0.0 ? step(0.1, sin(uTime * 21.0 + aPower * 40.0) + sin(uTime * 6.7 + aPower * 90.0)) : aPower);
  vColor.rgb = mix(color, instanceColor, aLight.y);`;

const VALUES = `
  uniform sampler2D uNoise;
  uniform float uWetness;
  uniform float uDust;
  varying float vCarHeight;
  varying float vCarPower;
  #define carDust uDust
  #define carPower vCarPower
  #define carClock 0.0`;

const edit = (hasBodies) => (shader) => {
  useCheapReflections(shader, 0.6);
  useTubeLight(shader, 'vCarHeight');
  place(shader, hasBodies);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      attribute vec4 aCar;
      attribute vec2 aLight;
      attribute float aPower;
      ${hasBodies ? 'attribute vec3 secondNormal;\nattribute vec3 thirdNormal;' : ''}
      uniform float uTime;
      varying float vCarHeight;
      varying float vCarPower;`)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${hasBodies ? 'objectNormal = carBody() == 0 ? normal : carBody() == 1 ? secondNormal : thirdNormal;' : ''}`);
  drawCars(shader, { vertex: VERTEX(hasBodies), values: VALUES });
};

/** The material of the cars beside the road. With `hasBodies` it picks one of the three bodies that stackBodies has put into one shape. */
export const createVehicleMaterial = (uniforms, hasBodies) =>
  patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true }), hasBodies ? 'cars' : 'wrecks', { ...uniforms, uPanelGaps: { value: panelGaps() } }, edit(hasBodies));

/** Lets the shadows of cars with bodies to choose from follow the body that is shown. */
export const createVehicleShadow = () =>
  patchMaterial(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'car shadows', {}, (shader) => place(shader, true));

/** Puts the bodies, alike but for the places of their vertices, into one shape. */
export function stackBodies([first, second, third]) {
  for (const [name, { attributes }] of [['second', second], ['third', third]]) {
    first.setAttribute(`${name}Position`, attributes.position);
    first.setAttribute(`${name}Normal`, attributes.normal);
  }
  return first;
}
