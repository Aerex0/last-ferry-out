import { createFacadeMaterials } from '../buildings/facadeMaterial.js';
import { createPropMaterial } from '../materials.js';

/** GLSL: the most that haze may hide of something huge, until it fades away before the end of the view at 900 m. */
export const GIANT_HAZE = 'mix(0.6, 1.0, smoothstep(640.0, 880.0, fogReach))';

/** Copies of the building and prop materials whose haze stops short of hiding them, so silhouettes carry for half a kilometre and more. */
export function createGiantMaterials(uniforms) {
  const { facadeFar, facadeDepth } = createFacadeMaterials(uniforms);
  const prop = createPropMaterial(uniforms, true);
  for (const material of [facadeFar, prop]) material.defines = { ...material.defines, FOG_LIMIT: GIANT_HAZE };
  return { facade: facadeFar, facadeDepth, prop };
}
