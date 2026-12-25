import * as THREE from 'three';
import { GROUND_PARS } from '../../hazards/groundShader.js';
import { lerp, smoothstep } from '../../core/math.js';
import { useCheapReflections } from '../cheapReflections.js';
import { patchMaterial } from '../patchMaterial.js';
import { SURFACE_PARS } from '../surfaces.js';

/** A drift stands here, just inside the kerb: whatever stands beyond it slides into the holes of the breaking ground as a whole. */
const AT = 7;
const HALF_LENGTH = 7;
/** Metres from the middle of the road: where its tongue ends at most, its ridge, and where it has run out on the pavement. */
const [TONGUE, RIDGE, FOOT] = [4.7, 8.5, 11.8];
const PEAK = 0.27;
const PAVEMENT = 0.14;
const [COLUMNS, ROWS] = [14, 18];

/** How much sand lies at a place along the drift, from -1 to 1: it creeps up slowly and ends short. */
const heapAt = (along) => smoothstep(-1, 0.25, along) * smoothstep(1, 0.35, along);

function heightAt(out, along) {
  const heap = heapAt(along);
  const tongue = lerp(RIDGE - 0.6, TONGUE, heap * heap);
  const rise = smoothstep(tongue, RIDGE, out);
  return { height: lerp(PEAK * heap * rise, PAVEMENT + 0.02, smoothstep(RIDGE, FOOT, out)), sand: heap * smoothstep(tongue, tongue + 1.1, out) * smoothstep(FOOT, FOOT - 1.6, out) };
}

/** A tongue of sand that has blown over the kerb onto the road. x runs away from the road, whichever side it lies on. */
export function sandDrift() {
  const drift = new THREE.PlaneGeometry(FOOT - TONGUE, HALF_LENGTH * 2, COLUMNS, ROWS).rotateX(-Math.PI / 2).translate((FOOT + TONGUE) / 2 - AT, 0, 0);
  drift.deleteAttribute('uv');
  const { position } = drift.attributes;
  const sand = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const place = heightAt(position.getX(i) + AT, position.getZ(i) / HALF_LENGTH);
    position.setY(i, place.height + 0.012);
    sand[i] = place.sand;
  }
  drift.setAttribute('aSand', new THREE.BufferAttribute(sand, 1));
  drift.computeVertexNormals();
  return drift;
}

/** Where to put one: `side` of the road, with the size of its heap. */
export const driftPlace = (s, side, size, length) => ({ s, x: side * AT, yaw: side > 0 ? 0 : Math.PI, sy: size, sz: length });

const PAINT = `
{
  if (isGone(vSpot.x, vSpot.y)) discard;
  vec4 broad = texture2D(uNoise, vSpot / 41.0);
  vec4 fine = texture2D(uNoise, vec2(vSpot.x + vSpot.y * 0.13, vSpot.y) / 9.0);
  Surface sand = surfaceSpread(SAND, vSpot);
  float cover = vSand * 1.5 + (fine.g - 0.5) * 1.3 + (sand.height - 0.5) * 0.35 - 0.42;
  diffuseColor = vec4(sand.colour * vec3(0.84, 0.98, 1.16) * (0.75 + broad.g * 0.4), smoothstep(0.0, 0.3, cover));
  sandLean = sand.slope;
}`;

/** Lies in the colours of the sand that the road's shader draws, see roadMaterial.js, so that no border shows between them. */
export function createDriftMaterial(uniforms) {
  const material = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  return patchMaterial(material, 'sandDrift', uniforms, (shader) => {
    useCheapReflections(shader, 0);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSand;\nattribute vec2 aHome;\nvarying float vSand;\nvarying vec2 vSpot;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSand = aSand;
        vSpot = aHome + sign(aHome.x) * vec2(position.x, -position.z) * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vSand;\nvarying vec2 vSpot;\nvec2 sandLean;\n${SURFACE_PARS}\n${GROUND_PARS}`)
      .replace('#include <map_fragment>', PAINT)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + mat3(viewMatrix) * vec3(sandLean.x, 0.0, -sandLean.y));');
  });
}
