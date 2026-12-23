/** Binds shared uniforms and a shader edit to a material, with a stable program cache key. */
export function patchMaterial(material, key, uniforms, edit) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    edit(shader);
  };
  material.customProgramCacheKey = () => key;
  return material;
}
