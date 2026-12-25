/** Light on dust, the same for everything made of it. `open` is 0 in a crease and 1 on a head. */
export const DUST_LIGHT = /* glsl */ `
  uniform vec3 sunLight;
  uniform vec3 skyLight;
  uniform vec3 groundLight;
  uniform vec3 dust;
  uniform vec3 soot;
  uniform float canyon;

  vec3 litDust(vec3 normal, vec3 toSun, float height, float open, float dark) {
    float roofs = mix(1.0, smoothstep(12.0, 46.0, height), canyon);
    float sun = smoothstep(-0.15, 1.0, dot(normal, toSun)) * roofs;
    vec3 light = mix(groundLight * 0.5, skyLight, smoothstep(-0.7, 1.0, normal.y)) * mix(0.14, 1.0, open);
    light += sunLight * sun * mix(0.05, 1.0, open * open);
    return mix(dust, soot, dark) * light;
  }

  // Thin dust glows where the sun stands behind it.
  vec3 glowingDust(vec3 sight, vec3 toSun, float thin) {
    return dust * sunLight * pow(max(0.0, dot(normalize(sight), toSun)), 5.0) * thin * (1.0 - 0.8 * canyon);
  }
`;

/** Turns a corner of a quad around `centre` towards the camera, `up` being its upper side in the picture. `alpha` fades close to the camera. */
export const PUFF_VERTEX = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  uniform float time;
  varying vec2 vUv;
  varying vec3 vLook;
  varying vec3 vSight;
  varying float vHeight;

  vec4 puffCorner(vec3 centre, vec2 size, vec2 up, float seed, float alpha) {
    vec2 corner = position.x * size.x * vec2(up.y, -up.x) + position.y * size.y * up;
    vec4 mvPosition = viewMatrix * vec4(centre, 1.0);
    mvPosition.xy += corner;
    vHeight = centre.y + dot(corner, viewMatrix[1].xy);
    vUv = position.xy * 2.0;
    vSight = centre - cameraPosition;
    vLook = vec3(seed, alpha * smoothstep(1.5, 9.0, -mvPosition.z), seed * 6.3 + time * (fract(seed * 7.0) - 0.5) * 0.8);
    return mvPosition;
  }
`;

/** `softness`: how gently a puff thins out towards its edges, 0.4 for boiling dust. */
export const puffFragment = (softness) => /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform sampler2D billows;
  varying vec2 vUv;
  varying vec3 vLook;
  varying vec3 vSight;
  varying float vHeight;
  ${DUST_LIGHT}

  void main() {
    float reach = dot(vUv, vUv);
    if (reach > 1.0) discard;
    mat2 turn = mat2(cos(vLook.z), sin(vLook.z), -sin(vLook.z), cos(vLook.z));
    vec3 heads = texture2D(billows, turn * vUv * 0.3 + vLook.x * vec2(3.1, 7.7)).rgb;
    float thickness = 1.0 - sqrt(reach) - (0.86 - heads.r) * 1.5;
    float alpha = smoothstep(0.0, ${softness.toFixed(2)}, thickness) * vLook.y * smoothstep(0.0, 1.6, vHeight);
    if (alpha < 0.01) discard;
    vec2 slope = (heads.gb * 2.0 - 1.0) * turn;
    vec3 normal = normalize(vec3(vUv * 0.9 - slope * 1.5, sqrt(1.0 - reach) + 0.2));
    vec3 color = litDust(normalize(normal * mat3(viewMatrix)), fogSun.xyz, vHeight, smoothstep(0.45, 0.85, heads.r), 0.0);
    color += glowingDust(vSight, fogSun.xyz, 1.0 - 0.8 * alpha);
    gl_FragColor = vec4(color, alpha);
    #include <fog_fragment>
  }
`;
