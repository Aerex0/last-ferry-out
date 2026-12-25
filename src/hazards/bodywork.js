import { drawCars } from './carShader.js';
import { panelGaps } from './panelGaps.js';

/** The first of the layers beyond the photos: from here on `photo.z` tells which part of a car a vertex belongs to. */
export const FIRST_PART = 100;

const VERTEX = /* glsl */ `
  mat4 carStand = modelMatrix * batchingMatrix;
  vCar = vec4(photo.xy, max(photo.z - ${FIRST_PART}.0, 0.0), skin.x);
  vCarPlace = position;
  vCarRay = position - carEye(carStand);
  vCarOwn = vec3(fract(dot(getBatchingColor(getIndirectIndex(gl_DrawID)), vec3(91.7, 47.3, 23.9))), skin.y, 0.0);`;

const VALUES = /* glsl */ `
  #define carDust ((1.0 - uWetness) * 0.7)
  #define carPower vSkin.w
  #define carClock uTime`;

/** Lets the material of the obstacles draw the parts of cars, see carShader.js. */
export function withBodywork(material) {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.uniforms.uPanelGaps = { value: panelGaps() };
    drawCars(shader, { vertex: VERTEX, values: VALUES, ready: 'if (carPart > 0) shelter = 1.0;' });
  };
  material.customProgramCacheKey = () => `${key} with cars`;
  return material;
}
