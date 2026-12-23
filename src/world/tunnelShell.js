import * as THREE from 'three';
import { ROAD, VIEW } from '../config.js';
import { createRibbon } from './ribbon.js';
import { legAt } from './route.js';
import { GAP_SPACING } from './scenery/tunnel.js';

const SEGMENTS = 15;
const WALL = ROAD.tunnelWall;
const HALF_SECTION = [[WALL, 0], [WALL, 1.1], [WALL, 4.2], [8.4, 5.8], [6.4, 6.9], [3, 7.3], [0, 7.4]];
const SECTION = [...HALF_SECTION.map(([x, y]) => [-x, y]), ...HALF_SECTION.slice(0, -1).reverse()];

const PARS = `
varying vec4 vShell;
varying float vHeight;
uniform sampler2D uNoise;
uniform float uTime;
vec3 shellLight;`;

// vShell: x across the tunnel, s along the route.
const SURFACE = `
{
  float x = vShell.x;
  float s = vShell.y;
  float around = x + vHeight;
  vec4 broad = texture2D(uNoise, vec2(around, s) / 29.0);
  vec4 fine = texture2D(uNoise, vec2(around, s) / 5.0);

  float index = floor(s / ${GAP_SPACING}.0);
  vec2 hole = vec2((mod(s, ${GAP_SPACING}.0) - ${GAP_SPACING / 2}.0) / 4.5, (x - sin(index * 2.4) * 3.5) / 2.8);
  float torn = length(hole) + (fine.r - 0.5) * 1.3 + (broad.g - 0.5) * 0.8;
  if (vHeight > 5.5 && torn < 1.0) discard;

  float tiled = 1.0 - smoothstep(3.9, 4.1, vHeight);
  vec2 tiles = vec2(s / 0.6, vHeight / 0.3);
  vec2 joint = smoothstep(vec2(0.0), fwidth(tiles) * 1.5 + 0.04, 0.5 - abs(fract(tiles) - 0.5));
  vec3 ceramic = vec3(0.2, 0.25, 0.23) * mix(0.45, 1.0, joint.x * joint.y) * (0.6 + broad.r * 0.7);
  float panel = smoothstep(0.0, fwidth(s / 6.0) + 0.006, 0.5 - abs(fract(s / 6.0) - 0.5));
  vec3 concrete = vec3(0.09, 0.095, 0.095) * (0.5 + fine.b * 0.5 + broad.g * 0.6) * mix(0.35, 1.0, panel);
  vec3 colour = mix(concrete, ceramic, tiled);
  colour = mix(colour, vec3(0.55, 0.33, 0.03), step(vHeight, 1.1) * step(0.75, vHeight) * step(0.5, fract((s + vHeight) / 2.4)));
  colour *= 1.0 - (1.0 - fine.a) * smoothstep(0.52, 0.72, broad.r) * 0.7;
  colour *= 0.55 + 0.45 * smoothstep(0.35, 0.65, texture2D(uNoise, vec2(s / 3.0, vHeight / 40.0)).g);
  colour *= mix(1.0, 0.3, smoothstep(1.7, 1.0, torn) * step(5.0, vHeight));
  diffuseColor.rgb = colour;

  float tube = mod(s, 8.0);
  tube = min(tube, 8.0 - tube);
  float near = smoothstep(5.0, 0.0, length(vec2(tube * 0.9, abs(x) - 5.4) + vec2(0.0, (7.0 - vHeight) * 0.75)));
  shellLight = colour * vec3(0.6, 0.95, 0.9) * (0.35 + near * near * 6.0);
}`;

function createMaterial({ uNoise, uTime }) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.55, side: THREE.DoubleSide, envMapIntensity: 0.2 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uNoise, uTime });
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
  const profile = SECTION.map(([x, y]) => ({ x, y, u: x }));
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
