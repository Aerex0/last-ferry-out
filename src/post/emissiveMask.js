import * as THREE from 'three';

const EMISSION = /* glsl */ `
#ifdef OPAQUE
  #if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG ) || defined( TOON )
    vec3 emission = totalEmissiveRadiance;
  #else
    vec3 emission = outgoingLight;
  #endif
  #ifdef USE_FOG
    emission *= 1.0 - fogFactor;
  #endif
  gl_FragColor.a = 2.0 + max( emission.r, max( emission.g, emission.b ) );
#endif`;

/**
 * Makes the scene's alpha channel hold 2 + the light a surface emits itself, which is how bloom tells a lamp from a
 * bright wall. Blending keeps it true: additive sprites add to it, and smoke in front pulls it down towards 1.
 */
export function installEmissiveMask() {
  const { ShaderChunk } = THREE;
  if (!ShaderChunk.dithering_fragment.includes(EMISSION)) ShaderChunk.dithering_fragment += EMISSION;
}

export const READ_MASK = /* glsl */ `
  float ownLight(float mask) {
    return max(mask - 2.0, 0.0);
  }

  /** 1 for a bare surface, 0 for one hidden by smoke or for the sky. */
  float bareness(float mask) {
    return clamp(mask - 1.0, 0.0, 1.0);
  }
`;
