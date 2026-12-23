import * as THREE from 'three';
import { VIEW } from '../config.js';
import { createRibbon } from './ribbon.js';
import { legAt } from './route.js';
import { GAP_SPACING } from './roadLayout.js';
import { SURFACE_PARS } from './surfaces.js';
import { SECTION } from './tunnelSection.js';

const SEGMENTS = 15;
const PARS = `
varying vec4 vShell;
varying float vHeight;
uniform float uTime;
vec3 shellLight;
${SURFACE_PARS}`;

// vShell: x across the tunnel, s along the route, metres along the wall and vault.
const SURFACE = `
{
  float x = vShell.x;
  float s = vShell.y;
  float around = vShell.z;
  vec4 broad = texture2D(uNoise, vec2(around, s) / 29.0);
  vec4 fine = texture2D(uNoise, vec2(around, s) / 5.0);

  float index = floor(s / ${GAP_SPACING}.0);
  vec2 hole = vec2((mod(s, ${GAP_SPACING}.0) - ${GAP_SPACING / 2}.0) / 4.5, (x - sin(index * 2.4) * 3.5) / 2.8);
  float torn = length(hole) + (fine.r - 0.5) * 1.3 + (broad.g - 0.5) * 0.8;
  if (vHeight > 5.5 && torn < 1.0) discard;

  float tiled = 1.0 - smoothstep(3.9, 4.1, vHeight);
  float panel = smoothstep(0.0, fwidth(s / 6.0) + 0.006, 0.5 - abs(fract(s / 6.0) - 0.5));
  vec3 concrete = concreteSurface(vec2(around, s), broad.g).colour * 0.36 * mix(0.35, 1.0, panel);
  vec3 colour = mix(concrete, liningSurface(vec2(s, vHeight), broad.r).colour, tiled);
  colour = mix(colour, vec3(0.55, 0.33, 0.03), step(vHeight, 1.1) * step(0.75, vHeight) * step(0.5, fract((s + vHeight) / 2.4)));
  colour *= 1.0 - (1.0 - fine.a) * smoothstep(0.52, 0.72, broad.r) * 0.7;
  colour *= 0.55 + 0.45 * smoothstep(0.35, 0.65, texture2D(uNoise, vec2(s / 3.0, vHeight / 40.0)).g);
  colour *= mix(1.0, 0.3, smoothstep(1.7, 1.0, torn) * step(5.0, vHeight));
  diffuseColor.rgb = colour;

  float tube = mod(s, 8.0);
  tube = min(tube, 8.0 - tube);
  float near = smoothstep(5.0, 0.0, length(vec2(tube * 0.9, abs(x) - 5.4) + vec2(0.0, (7.0 - vHeight) * 0.75)));
  float beam = smoothstep(2.6, 0.7, torn) * step(4.0, vHeight) + smoothstep(9.0, 1.0, abs(mod(s, ${GAP_SPACING}.0) - ${GAP_SPACING / 2}.0)) * 0.12;
  shellLight = colour * vec3(0.55, 0.95, 0.88) * (0.22 + near * near * 5.0) + colour * vec3(0.8, 0.95, 1.0) * beam * 1.6;
}`;

function createMaterial({ uNoise, uTime, uGrain, uSharp }) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.55, side: THREE.DoubleSide, envMapIntensity: 0.2 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uNoise, uTime, uGrain, uSharp });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aShell;\nvarying vec4 vShell;\nvarying float vHeight;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShell = aShell;\nvHeight = position.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <map_fragment>', SURFACE)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += shellLight;');
  };
  return material;
}

export function createTunnelShell(track, uniforms) {
  let around = 0;
  const profile = SECTION.map(([x, y], i) => {
    if (i > 0) around += Math.hypot(x - SECTION[i - 1][0], y - SECTION[i - 1][1]);
    return { x, y, u: x, around };
  });
  const ribbon = createRibbon(track, profile, SEGMENTS, createMaterial(uniforms), 'aShell');
  ribbon.mesh.receiveShadow = false;
  const row = { s: 0, z: 0, w: 0 };
  const occupied = new Set();

  const tunnelSpan = (start) => {
    const first = legAt(start);
    if (first.leg.zone === 'tunnel') return first;
    const next = legAt(start + VIEW.chunkLength);
    return next.leg.zone === 'tunnel' ? next : null;
  };

  const writeChunk = (slot, start) => {
    const span = tunnelSpan(start);
    if (span) occupied.add(slot);
    else occupied.delete(slot);
    ribbon.mesh.visible = occupied.size > 0;
    ribbon.write(slot, (i) => {
      const s = start + (i / SEGMENTS) * VIEW.chunkLength;
      row.s = span ? Math.min(span.end, Math.max(span.start, s)) : null;
      return row;
    });
  };

  return { ...ribbon, writeChunk };
}
