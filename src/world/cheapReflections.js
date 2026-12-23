/**
 * Replaces the sky-probe lookups of a standard material: the hemisphere light already provides the
 * diffuse part, and only glossy pixels are worth the mirror part.
 */
export function useCheapReflections(shader, glossLimit) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <lights_fragment_maps>',
    `#ifdef USE_ENVMAP
      float mirrorShare = smoothstep(${glossLimit.toFixed(2)}, ${(glossLimit - 0.3).toFixed(2)}, material.roughness);
      if (mirrorShare > 0.0) radiance += mirrorShare * getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);
    #endif`,
  );
}
