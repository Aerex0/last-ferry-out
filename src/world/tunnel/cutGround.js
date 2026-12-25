import * as THREE from 'three';
import { clamp } from '../../core/math.js';
import { createWildMaterial, LEAN } from '../wildGround.js';
import { CUT } from './course.js';
import { groundAt, hasGround, surfaceAt } from './cutShape.js';

/** Distances from the middle of the road at which the ground is measured. */
const ACROSS = [7.7, 8.2, 8.7, 9.05, 9.65, 10.1, 10.6, 11.2, 11.9, 12.6, 13.3, 14, 14.8, 15.6, 16.4, 17.2, 18, 18.8, 19.6, 20.5, 21.4, 22.4, 23.5, 24.8, 26.4, 28.6, 32, 37, 44, 52];
const OVER_VAULT = [6.4, 5, 3.6, 2.1, 0.7];
const STEP = 0.8;
/** Metres of hill that show beyond the ends of the cut, in ever longer steps. */
const BEYOND = [0.4, 0.8, 1.2, 1.7, 2.2, 2.7, 3.2, 3.8, 4.4, 5, 5.7, 6.6, 8, 10.5, 14, 20, 28];

// Turf, dark soil with roots, ochre loam full of stones, a pale band of clay and bedrock at the bottom: the layers of the
// hill where it broke open. vGround is how many metres of it have gone.
const LAYERS = `
{
  vec3 face = normalize(vFace);
  bool sideways = abs(face.x) > abs(face.z);
  vec2 wall = sideways ? vSpot.zy : vSpot.xy;
  bool flatter = face.y > 0.74;
  vec2 at = flatter ? vSpot.xz : wall;
  vec4 broad = texture2D(uNoise, vSpot.xz / 41.0);
  vec4 fine = texture2D(uNoise, at / 7.0 + vSpot.y / 31.0);
  vec4 grain = texture2D(uNoise, at / 2.1);
  float depth = vGround + (fine.r - 0.5) * 2.2 + (broad.g - 0.5) * 3.0 + (grain.g - 0.5) * 0.5;

  Surface soil = surfacePhoto(EARTH, at / 1.2);
  Surface stones = surfacePhoto(RUBBLE, at / 1.4);
  vec3 tint = mix(vec3(0.5, 0.42, 0.34), vec3(2.0, 1.36, 0.8), smoothstep(0.5, 1.3, depth));
  tint = mix(tint, vec3(3.0, 2.3, 1.5), smoothstep(5.6, 5.9, depth) * smoothstep(7.6, 7.2, depth));
  soil.colour *= tint * mix(0.72, 1.25, texture2D(uNoise, vec2(depth / 4.7, (at.x + broad.r * 9.0) / 90.0)).r);
  stones.colour *= vec3(0.75, 0.62, 0.48);
  float stony = smoothstep(0.52, 0.6, fine.g * 0.55 + grain.r * 0.3 + (stones.height - 0.5) * 0.35 + 0.12 * smoothstep(1.0, 6.0, depth) + (flatter ? 0.1 : 0.0)) * smoothstep(0.8, 2.0, depth);
  Surface ground = mixed(soil, stones, stony);
  float bedrock = flatter ? 0.0 : smoothstep(8.0, 8.6, depth + (grain.r - 0.5) * 1.6);
  if (bedrock > 0.0) {
    Surface rock = rockFace(at, fine, -2.0);
    rock.colour *= mix(vec3(1.7, 1.4, 1.1), vec3(1.05, 1.05, 1.05), hash(vec2(floor(depth * 0.7 + fine.g * 1.5), 7.0)));
    ground = mixed(ground, rock, bedrock);
  }
  float grown = smoothstep(0.55, 0.3, depth) * smoothstep(0.45, 0.7, face.y);
  if (grown > 0.0) ground = mixed(ground, turf(vSpot.xz, broad, fine, grain), grown);

  float running = smoothstep(0.5, 0.72, texture2D(uNoise, vec2(at.x / 5.3 + fine.r * 0.7, vSpot.y / 19.0)).g) * (1.0 - grown);
  diffuseColor.rgb = ground.colour * mix(0.4, 1.0, ground.shade) * mix(1.0, 0.68, running);
  groundLean = flatter ? ${LEAN.onMap} : ${LEAN.onWall};
  float rough = 1.0;
  weather(diffuseColor.rgb, rough, face.y, 0.5);
}`;

const lines = () => {
  const across = [...ACROSS.map((x) => -x).reverse(), ...OVER_VAULT.map((x) => -x), ...[...OVER_VAULT].reverse(), ...ACROSS];
  const steps = Math.round((CUT.to - CUT.from) / STEP);
  const inside = Array.from({ length: steps + 1 }, (_, i) => CUT.from + ((CUT.to - CUT.from) * i) / steps);
  return { across, along: [...BEYOND.map((away) => CUT.from - away).reverse(), ...inside, ...BEYOND.map((away) => CUT.to + away)] };
};

/** Hollows lie in the shade and ridges catch the light: the brightness of every place by the heights around it. */
function shades(heights, width) {
  const rows = heights.length / width;
  const at = (row, column) => heights[clamp(row, 0, rows - 1) * width + clamp(column, 0, width - 1)];
  return heights.map((height, i) => {
    const [row, column] = [Math.floor(i / width), i % width];
    const around = [1, 2].flatMap((far) => [at(row - far, column), at(row + far, column), at(row, column - far), at(row, column + far)]);
    return clamp(1 + (height - around.reduce((sum, value) => sum + value, 0) / around.length) * 0.8, 0.4, 1.35);
  });
}

/** The hill around the open cut in road space, with its origin so many metres into the tunnel. */
export function cutGround(origin) {
  const { across, along } = lines();
  const position = [];
  const heights = [];
  const depth = [];
  const index = [];
  along.forEach((metres, row) => across.forEach((x, column) => {
    const y = groundAt(x, metres);
    position.push(x, y, origin - metres);
    heights.push(y);
    depth.push(surfaceAt(x, metres) - y);
    if (!row || !column || !hasGround((x + across[column - 1]) / 2, (metres + along[row - 1]) / 2)) return;
    const corner = row * across.length + column;
    index.push(corner - 1, corner - across.length - 1, corner - across.length, corner - 1, corner - across.length, corner);
  }));
  const ground = new THREE.BufferGeometry();
  ground.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  ground.setAttribute('aGround', new THREE.Float32BufferAttribute(depth, 1));
  ground.setAttribute('color', new THREE.Float32BufferAttribute(shades(heights, across.length).flatMap((shade) => [shade, shade, shade]), 3));
  ground.setIndex(index);
  ground.computeVertexNormals();
  return ground;
}

export function createCutMaterial(uniforms) {
  const material = createWildMaterial(uniforms, 'open-cut', LAYERS);
  material.vertexColors = true;
  return material;
}
