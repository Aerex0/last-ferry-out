import { createFacadeMaterials } from '../buildings/facadeMaterial.js';
import { createPropMaterials } from '../materials.js';

/** Copies of the building and prop materials whose haze stops short of hiding them, so silhouettes carry for a kilometre. */
export function createGiantMaterials(uniforms) {
  const { facadeFar, facadeDepth } = createFacadeMaterials(uniforms);
  const { prop } = createPropMaterials(uniforms);
  for (const material of [facadeFar, prop]) material.defines = { ...material.defines, FOG_LIMIT: '0.6' };
  return { facade: facadeFar, facadeDepth, prop };
}
