import * as THREE from 'three';

/** Thins FogExp2 with altitude so towers and sky gaps read through the haze. Affects every material. */
export function installHeightFog() {
  THREE.ShaderChunk.fog_pars_vertex = `
#ifdef USE_FOG
  varying float vFogDepth;
  varying float vFogHeight;
#endif`;
  THREE.ShaderChunk.fog_vertex = `
#ifdef USE_FOG
  vFogDepth = -mvPosition.z;
  vFogHeight = dot(vec3(viewMatrix[1][0], viewMatrix[1][1], viewMatrix[1][2]), mvPosition.xyz - viewMatrix[3].xyz);
#endif`;
  THREE.ShaderChunk.fog_pars_fragment = `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying float vFogHeight;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;
  THREE.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogThinning = mix(1.0, 0.5, smoothstep(6.0, 90.0, vFogHeight));
    float fogDistance = fogDensity * fogThinning * vFogDepth;
    float fogFactor = 1.0 - exp(-fogDistance * fogDistance);
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`;
}
