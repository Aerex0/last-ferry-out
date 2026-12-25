import * as THREE from 'three';
import { VIEW } from '../config.js';
import { patchMaterial } from './patchMaterial.js';
import { createRibbon } from './ribbon.js';
import { LAP_LENGTH, legAt } from './route.js';
import { GAP_SPACING } from './roadLayout.js';
import { DECAL_PARS, SURFACE_PARS } from './surfaces.js';
import { BAYS, CUT, FIRE, metresOf, TUNNEL } from './tunnel/course.js';
import { HOLE, HOLE_PARS } from './tunnel/hole.js';
import { TUBE_PARS, TUNNEL_PARS } from './tubeLight.js';
import { SECTION, TUBES } from './tunnelSection.js';

const SEGMENTS = 15;
const TILED_HEIGHT = 4.0;
/** The walls end and the vault begins at this height. */
const [, WALL_TOP] = SECTION[1];

/** Where the sun can reach the walls, in metres into the tunnel: at both ends and around the open cut. */
const SUNLIT = [[-90, 90], [CUT.from - 110, CUT.to + 20], [TUNNEL.length - 60, TUNNEL.length + 20]];
const isSunlit = (metres) => SUNLIT.some(([from, to]) => metres > from && metres < to);

const inBay = ({ from, to, side }) => `(x ${side > 0 ? '>' : '<'} 0.0 && metres > ${from}.0 && metres < ${to}.0)`;

/** GLSL: where the lining is gone. Parts that are built to measure around such a place have 1 + the metres to the next break in shell.w. */
const OPENINGS = `
${HOLE_PARS}
// How far a spot of the vault lies from the middle of the hole in its stretch, as a share of the way to the edge.
float tornAt(float x, float s) {
  float index = floor(s / ${GAP_SPACING}.0);
  vec2 from = vec2((mod(s, ${GAP_SPACING}.0) - ${GAP_SPACING / 2}.0) / ${HOLE.along.toFixed(1)}, (x - sin(index * 2.4) * 3.5) / ${HOLE.across.toFixed(1)}) * (1.0 - 2.0 * mod(index, 2.0));
  return length(from) / holeEdge(atan(from.y, from.x));
}
bool isMissing(vec4 shell, float height) {
  if (shell.w > 0.5) return false;
  float x = shell.x;
  float metres = mod(shell.y, ${LAP_LENGTH}.0) - ${TUNNEL.start}.0;
  if (metres > ${CUT.from}.0 && metres < ${CUT.to}.0) return true;
  if (height > ${WALL_TOP.toFixed(1)}) return height > 5.5 && hasHole(shell.y) && tornAt(x, shell.y) < 1.0;
  return ${BAYS.map(inBay).join(' || ')};
}`;

const PARS = `
varying vec4 vShell;
varying float vHeight;
varying vec3 vShellRay;
uniform float uTime;
vec3 shellLight;
vec2 shellSlope;
float shellRough;
${SURFACE_PARS}
${DECAL_PARS}
${TUNNEL_PARS}
${TUBE_PARS}
${OPENINGS}

/** How much of a tube row shows at a point under the vault, softened by \`blur\` metres. */
float tubesAt(vec2 at, float blur) {
  float along = abs(mod(at.y + ${TUBES.spacing / 2}.0, ${TUBES.spacing}.0) - ${TUBES.spacing / 2}.0) - ${(TUBES.length / 2).toFixed(1)};
  float across = abs(abs(at.x) - ${TUBES.x}) - 0.2;
  float spread = min(1.0, 0.3 / (0.2 + blur));
  return smoothstep(blur, -blur, along) * smoothstep(blur, -blur, across) * spread;
}

// Tiles that keep their glaze, grimy from the road up and streaked from above. Where they have come off there is
// mortar, and in the worst places the reinforcement.
Surface tiledWall(float s, vec4 broad, vec4 fine, float ruin) {
  vec2 at = vec2(s, vHeight);
  Surface wall = surfacePhoto(LINING, at);
  wall.colour = mix(wall.colour, vec3(dot(wall.colour, vec3(0.3333))), 0.55);
  float worn = fine.r * 0.45 + broad.g * 0.62 + (ruin - 0.6) * 0.09;
  float lost = smoothstep(0.6, 0.62, worn + (wall.height - 0.5) * 0.02);
  if (lost > 0.0) {
    Surface mortar = surfacePhoto(CONCRETE, at * 1.7);
    float deep = smoothstep(0.665, 0.68, worn);
    if (deep > 0.0) mortar = mixed(mortar, surfacePhoto(CONCRETE_BROKEN, at), deep);
    mortar.colour *= mix(0.45, 0.85, smoothstep(0.605, 0.64, worn));
    wall = mixed(wall, mortar, lost);
  }
  float band = smoothstep(0.02, 0.0, abs(vHeight - 1.16) - 0.13) * smoothstep(0.35, 0.5, wall.height * 0.4 + fine.g * 0.5) * (1.0 - lost);
  wall.colour = mix(wall.colour, vec3(0.42, 0.13, 0.035), band * 0.85);
  vec4 leak = texture(uDecalColour, vec3(s / 5.3, vHeight / ${TILED_HEIGHT.toFixed(1)}, float(LEAKS)));
  vec4 damp = texture(uDecalColour, vec3(s / 3.7, min(vHeight / 2.4, 0.99), float(DAMP)));
  wall.colour = mix(wall.colour, vec3(0.045, 0.038, 0.028), leak.a * smoothstep(0.35, 0.6, broad.r) * 0.9);
  wall.colour = mix(wall.colour, vec3(0.06, 0.05, 0.036), damp.a * 0.8);
  float soot = smoothstep(2.6, 0.0, vHeight) * 0.5 + smoothstep(0.35, 0.65, broad.g) * 0.45 + (fine.g - 0.3) * 0.5 + (ruin - 0.6) * 0.45;
  wall.colour *= mix(vec3(0.95, 0.9, 0.78), vec3(0.3, 0.25, 0.18), clamp(soot, 0.0, 1.0));
  wall.colour *= 1.0 - 0.45 * smoothstep(0.5, 0.2, abs(vHeight - 3.2)) * step(vShell.w, 0.5);
  wall.colour *= mix(0.4, 1.0, smoothstep(0.02, 0.09, ${TILED_HEIGHT.toFixed(1)} - vHeight));
  wall.rough = mix(wall.rough, 0.85, max(lost, damp.a * 0.7));
  return wall;
}

// Board-marked concrete, stained along its joints and crazed where the ground above has pressed on it.
Surface vault(float s, float around, vec4 broad, vec4 fine, float ruin) {
  vec2 at = vec2(s, around);
  Surface roof = surfaceSpread(CONCRETE, at);
  float crazed = smoothstep(0.5, 0.6, broad.g + (fine.r - 0.5) * 0.25 + (ruin - 0.6) * 0.2);
  if (crazed > 0.0) roof = mixed(roof, surfacePhoto(CONCRETE_CRACKED, at), crazed);
  float seam = min(abs(fract(s / 6.0) - 0.5) * 6.0, abs(fract(around / 2.6) - 0.5) * 2.6);
  vec4 leak = texture(uDecalColour, vec3(s / 6.0 + 0.5, abs(fract(around / 8.4) * 2.0 - 1.0), float(DAMP)));
  float stained = leak.a * smoothstep(0.38, 0.6, broad.r) + smoothstep(0.35, 0.0, seam) * smoothstep(0.4, 0.7, fine.g) * 0.5;
  roof.colour *= mix(0.3, 1.0, smoothstep(0.01, 0.04, seam)) * mix(vec3(0.68, 0.67, 0.62), vec3(0.24, 0.21, 0.16), min(stained, 1.0));
  return roof;
}

// Soft dark along the feet of the steel arches, which stand every eleven metres.
float besideRib(float s) { return mix(0.45, 1.0, smoothstep(0.1, 0.55, abs(mod(s + 5.5, 11.0) - 5.5))); }

// How strongly a row of tubes beside s lights this spot; how much it leans towards them is how much it faces them.
float tubesOn(float s, vec2 toTube, float leaning, vec2 powers) {
  vec2 from = vec2(mod(s, CELL), CELL - mod(s, CELL));
  vec2 along = max(from - ${(TUBES.length / 2).toFixed(1)}, 0.0);
  vec2 away = dot(toTube, toTube) + along * along;
  vec2 lit = min(max(leaning, 0.0) / (sqrt(away) * (0.35 + away)) * 26.0, 3.0) * smoothstep(CELL, CELL - 2.5, from);
  return dot(lit, powers);
}`;

// vShell: x across the tunnel, s along the route, metres along the wall and vault.
const SURFACE = `
{
  float x = vShell.x;
  float s = vShell.y;
  vec4 broad = texture2D(uNoise, vec2(vShell.z, s) / 29.0);
  vec4 fine = texture2D(uNoise, vec2(vShell.z, s) / 5.0);

  if (isMissing(vShell, vHeight)) discard;
  bool isTorn = hasHole(s);
  float torn = isTorn ? tornAt(x, s) + (fine.r - 0.5) * 0.3 : 9.0;
  float fromGap = mod(s, ${GAP_SPACING}.0) - ${GAP_SPACING / 2}.0;

  float ruin = mix(tunnelCell(floor(s / CELL), 0).a, tunnelCell(floor(s / CELL) + 1.0, 0).a, fract(s / CELL));
  Surface skin;
  if (vHeight < ${TILED_HEIGHT.toFixed(1)}) skin = tiledWall(s, broad, fine, ruin);
  else skin = vault(s, vShell.z, broad, fine, ruin);
  if (isTorn && vHeight > 5.0) {
    float shattered = smoothstep(1.9, 1.05, torn + (broad.r - 0.5) * 0.8);
    skin = mixed(skin, surfacePhoto(CONCRETE_CRACKED, vec2(s, vShell.z) * 1.3), shattered);
    skin.colour *= mix(vec3(1.0), vec3(0.42, 0.37, 0.3), shattered * (0.45 + fine.g));
  }
  float crushed = step(0.5, vShell.w) * smoothstep(0.7, 0.15, vShell.w - 1.0 + (fine.r - 0.5) * 1.8);
  if (crushed > 0.0) {
    Surface broken = surfacePhoto(RUBBLE, vec2(s, vShell.z) / 0.7);
    broken.colour *= vec3(0.2, 0.18, 0.155) / uSurfaceMean[RUBBLE].rgb;
    skin = mixed(skin, broken, crushed);
  }
  if (vShell.w < 0.5 && (!isTorn || abs(fromGap) > 8.0)) skin.colour *= besideRib(s);
  float fromFire = length(vec2((mod(s, float(${LAP_LENGTH})) - ${TUNNEL.start + FIRE.at}.0) * 0.55 - 3.0, x + 9.0));
  skin.colour *= mix(1.0, smoothstep(1.0, 13.0, fromFire + (fine.g - 0.5) * 5.0) * 0.92 + 0.08, smoothstep(1.4, 4.4, vHeight + broad.r));
  diffuseColor.rgb = skin.colour * mix(1.0, skin.shade, 0.6);
  shellSlope = skin.slope;
  shellRough = skin.rough;

  float side = step(0.0, x);
  vec3 toTubes = vec3(${TUBES.x} - abs(x), ${TUBES.x} + abs(x), ${TUBES.y} - vHeight);
  vec2 leaning = vHeight < ${TILED_HEIGHT.toFixed(1)} ? abs(toTubes.xy) + skin.slope.y * toTubes.z : 0.35 + abs(toTubes.xy) * 0.3;
  float lit = tubesOn(s, toTubes.xz, leaning.x, tubesBeside(s, side)) + tubesOn(s, toTubes.yz, leaning.y, tubesBeside(s, 1.0 - side));
  shellLight = tunnelGlow(s, 0.09) + TUBE_LIGHT * lit;
  if (isTorn) shellLight += vec3(0.85, 0.95, 1.0) * (smoothstep(2.6, 0.9, torn) * step(4.0, vHeight) * 1.3 + smoothstep(9.0, 1.0, abs(fromGap)) * 0.2);
  if (vHeight < 5.5) shellLight += lampOn(vec2(s, vHeight), side);
  shellLight *= diffuseColor.rgb;
}`;

// The glaze mirrors the tubes: follow the ray from the eye off the wall up to their height.
const LIGHT = `
reflectedLight.directDiffuse += shellLight;
reflectedLight.indirectDiffuse *= ownAmbient(vShell.y);
if (uSharp > 0.5 && vHeight < ${TILED_HEIGHT.toFixed(1)}) {
  float side = sign(vShell.x);
  vec3 inward = inverseTransformDirection(normal, viewMatrix);
  vec3 forward = cross(vec3(0.0, 1.0, 0.0), inward) * -side;
  vec3 ray = normalize(vShellRay);
  vec3 mirrored = reflect(ray, normalize(inward - (forward * shellSlope.x + vec3(0.0, shellSlope.y, 0.0)) * 0.35));
  float reach = (${TUBES.y} - vHeight) / max(mirrored.y, 0.02);
  vec2 hit = vec2(vShell.x - side * dot(mirrored, inward) * reach, vShell.y + dot(mirrored, forward) * reach);
  float fresnel = 0.05 + 0.95 * pow(1.0 - clamp(-dot(ray, inward), 0.0, 1.0), 5.0);
  float cell = floor(hit.y / CELL + 0.5);
  vec4 tubes = tunnelCell(cell, 0);
  reflectedLight.directSpecular += TUBE_LIGHT * 6.0 * fresnel * (1.0 - smoothstep(0.3, 0.8, shellRough)) * tubesAt(hit, reach * shellRough * 0.3) * tubePower(hit.x < 0.0 ? tubes.r : tubes.g, cell);
}`;

const passShell = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 aShell;\nvarying vec4 vShell;\nvarying float vHeight;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShell = aShell;\nvHeight = position.y;');
};

const createDepthMaterial = (uniforms) =>
  patchMaterial(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), 'tunnel-shadow', uniforms, (shader) => {
    passShell(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vShell;\nvarying float vHeight;\nuniform float uTime;\n${TUNNEL_PARS}\n${TUBE_PARS}\n${OPENINGS}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\nif (isMissing(vShell, vHeight)) discard;');
  });

/** The lining of the tunnel, tiled up to TILED_HEIGHT. aShell: x across the tunnel, s along the route, metres around it, and see OPENINGS. */
export function createShellMaterial(uniforms) {
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, envMapIntensity: 0 });
  return patchMaterial(material, 'tunnel', uniforms, (shader) => {
    passShell(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vShellRay;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShellRay = position - cameraPosition;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <map_fragment>', SURFACE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = shellRough;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${LIGHT}`);
  });
}

export function createTunnelShell(track, uniforms, material) {
  let around = 0;
  const profile = SECTION.map(([x, y], i) => {
    if (i > 0) around += Math.hypot(x - SECTION[i - 1][0], y - SECTION[i - 1][1]);
    return { x, y, u: x, around };
  });
  const ribbon = createRibbon(track, profile, SEGMENTS, material, 'aShell');
  ribbon.mesh.customDepthMaterial = createDepthMaterial(uniforms);
  ribbon.mesh.layers.enable(1);
  // Drawn first, because it hides whatever stands beyond the tunnel.
  ribbon.mesh.renderOrder = -3;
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

  const follow = (s) => {
    ribbon.follow(s);
    ribbon.mesh.receiveShadow = isSunlit(metresOf(s));
    ribbon.mesh.castShadow = ribbon.mesh.receiveShadow;
  };

  return { ...ribbon, writeChunk, follow };
}
