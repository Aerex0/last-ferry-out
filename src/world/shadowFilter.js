import * as THREE from 'three';

const FILTERED = `
      if ( shadowRadius > 1.5 ) {
        vec2 centre = shadowCoord.xy * shadowMapSize - 0.5;
        vec2 part = fract( centre );
        vec2 corner = floor( centre ) + 0.5;
        shadow = 0.0;
        for ( int y = -1; y <= 2; y ++ ) {
          for ( int x = -1; x <= 2; x ++ ) {
            vec2 weight = vec2( x < 0 ? 1.0 - part.x : x > 1 ? part.x : 1.0, y < 0 ? 1.0 - part.y : y > 1 ? part.y : 1.0 );
            shadow += weight.x * weight.y * texture2DCompare( shadowMap, ( corner + vec2( x, y ) ) / shadowMapSize, shadowCoord.z );
          }
        }
        shadow /= 9.0;
      } else {
      vec2 at = shadowCoord.xy * shadowMapSize - 0.5;
      vec2 blend = fract( at );
      vec2 base = ( floor( at ) + 0.5 ) / shadowMapSize;
      vec2 step1 = 1.0 / shadowMapSize;
      blend = smoothstep( 0.0, 1.0, blend );
      shadow = mix(
        mix( texture2DCompare( shadowMap, base, shadowCoord.z ), texture2DCompare( shadowMap, base + vec2( step1.x, 0.0 ), shadowCoord.z ), blend.x ),
        mix( texture2DCompare( shadowMap, base + vec2( 0.0, step1.y ), shadowCoord.z ), texture2DCompare( shadowMap, base + step1, shadowCoord.z ), blend.x ),
        blend.y );
      }
`;

const STREET_SHADE = `
uniform vec4 shadowHeight;
// Beyond the shadow map the fronts of the street still keep the sun off everything low.
float streetShade( vec3 place ) {
  return smoothstep( 3.0, 24.0, dot( vec4( place, 1.0 ), shadowHeight ) );
}
`;

/**
 * Swaps three's 17-tap shadow filter for a 4-tap one that weak GPUs can afford. A shadow radius above 1.5
 * selects a wider 16-tap tent without visible steps.
 */
export function installShadowFilter() {
  THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
    /(#if defined\( SHADOWMAP_TYPE_PCF \))[\s\S]*?(#elif defined\( SHADOWMAP_TYPE_PCF_SOFT \))/,
    `$1${FILTERED}$2`,
  )
    .replace('float getShadow(', `${STREET_SHADE}float getShadow(`)
    .replace('bool frustumTest = inFrustum && shadowCoord.z <= 1.0;', 'bool frustumTest = inFrustum && shadowCoord.z <= 1.0;\n    if (!inFrustum) shadow = streetShade(shadowCoord.xyz);');
}
