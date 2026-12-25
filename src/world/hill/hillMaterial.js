import { GIANT_HAZE } from '../landmarks/giantMaterials.js';
import { createWildMaterial, LEAN } from '../wildGround.js';

// Rock where it is steep or was cut away, grass and earth on the rest. vGround is how much bare rock there is.
const GROUND = `
{
  vec3 face = normalize(vFace);
  bool sideways = abs(face.x) > abs(face.z);
  vec2 wall = sideways ? vSpot.zy : vSpot.xy;
  vec4 broad = texture2D(uNoise, vSpot.xz / 61.0);
  vec4 fine = texture2D(uNoise, vSpot.xz / 11.0 + vSpot.y / 29.0);
  vec4 grain = texture2D(uNoise, (vSpot.xz + vSpot.y * 0.6) / 2.7);

  Surface rock = rockFace(wall, fine, face.y);
  float bare = smoothstep(0.4, 0.5, 1.0 - face.y + (fine.r - 0.5) * 0.55 + (vGround - 0.5) * 0.3 + (rock.height - 0.5) * 0.12);
  Surface ground = mixed(turf(vSpot.xz, broad, fine, grain), rock, bare);
  diffuseColor.rgb = ground.colour * mix(0.5, 1.0, ground.shade);
  groundLean = mix(${LEAN.onMap}, ${LEAN.onWall}, bare) * 0.8;
  float rough = 1.0;
  weather(diffuseColor.rgb, rough, face.y, 0.5);
}`;

export function createHillMaterial(uniforms) {
  const material = createWildMaterial(uniforms, 'hill', GROUND);
  material.defines = { FOG_LIMIT: GIANT_HAZE };
  return material;
}
