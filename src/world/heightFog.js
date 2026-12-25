import * as THREE from 'three';

/** Shared by reference with every fogged material: world direction to the sun, then strength; its glow colour, then how far that spreads. */
const fogSun = new Float32Array([0, 1, 0, 0]);
const fogSunColor = new Float32Array([1, 1, 1, 0]);
/** A stronger sun than this does not light the haze any further, so that it never turns white. */
const BRIGHTEST_GLOW = 4.8;
/** Turns a place in the shadow map into its height above the shade of the fronts, in metres. */
export const shadowHeight = new Float32Array([0, 0, 0, 0]);

const shareUniforms = (uniforms) => {
  uniforms.fogSun = { value: fogSun };
  uniforms.fogSunColor = { value: fogSunColor };
  uniforms.shadowHeight = { value: shadowHeight };
};

/** GLSL: what the sun adds to haze, for a view that points `facing` (0 to 1) towards it. */
export const FOG_LIGHT = `
uniform vec4 fogSun;
uniform vec4 fogSunColor;
vec3 fogLight(float facing) {
  return fogSunColor.rgb * fogSun.w * (pow(facing, mix(9.0, 3.5, fogSunColor.a)) * 0.8 + facing * facing * 0.16);
}`;

/**
 * Replaces three's fog everywhere: haze thins with altitude, pools near the ground and glows
 * toward the sun. Typed arrays survive uniform cloning by reference, so one write updates all materials.
 */
export function installHeightFog() {
  shareUniforms(THREE.UniformsLib.fog);
  for (const { uniforms } of Object.values(THREE.ShaderLib)) if (uniforms.fogColor) shareUniforms(uniforms);

  THREE.ShaderChunk.fog_pars_vertex = `
#ifdef USE_FOG
  varying vec3 vFogRay;
#endif`;
  THREE.ShaderChunk.fog_vertex = `
#ifdef USE_FOG
  vFogRay = mvPosition.xyz * mat3(viewMatrix);
#endif`;
  THREE.ShaderChunk.fog_pars_fragment = `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying vec3 vFogRay;
  #ifdef FOG_EXP2
    uniform float fogDensity;
    ${FOG_LIGHT}
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;
  THREE.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
  float fogReach = length(vFogRay);
  #ifdef FOG_EXP2
    float fogHeight = cameraPosition.y + vFogRay.y;
    float fogThinning = mix(1.18, 0.5, smoothstep(0.0, 85.0, fogHeight));
    float fogDistance = fogDensity * fogThinning * fogReach;
    float fogFactor = 1.0 - exp(-fogDistance * fogDistance);
    #ifdef FOG_LIMIT
      fogFactor = min(fogFactor, FOG_LIMIT);
    #endif
    vec3 fogTint = fogColor + fogLight(max(0.0, dot(vFogRay / max(fogReach, 0.001), fogSun.xyz)));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogTint, fogFactor);
  #else
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, fogFar, fogReach));
  #endif
#endif`;
}

/** Points the glow in the haze at the sun. */
export function aimFogGlow(direction, atmosphere) {
  direction.toArray(fogSun);
  fogSun[3] = 0.12 * Math.min(atmosphere.sunIntensity, BRIGHTEST_GLOW) * (1 - atmosphere.enclosed);
  fogSunColor.set(atmosphere.sunColor);
  fogSunColor[3] = atmosphere.canyon;
}
