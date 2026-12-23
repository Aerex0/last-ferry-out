const output = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

const shared = /* glsl */ `
  uniform sampler2D noise;
  uniform float time;
  uniform vec3 dustDark;
  uniform vec3 dustLight;
  uniform vec3 fogColor;
  uniform float fogDensity;
  float haze(float depth) {
    return clamp(1.0 - exp(-fogDensity * depth * 0.3), 0.0, 0.7);
  }
`;

export const sheetVertex = /* glsl */ `
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    vUv = uv;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vDepth = -view.z;
    gl_Position = projectionMatrix * view;
  }
`;

export const sheetFragment = /* glsl */ `
  ${shared}
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    vec2 at = vec2(vUv.x * 2.4, vUv.y * 1.5);
    float big = texture2D(noise, at + vec2(time * 0.015, -time * 0.06)).r;
    float fine = texture2D(noise, at * 2.7 + vec2(-time * 0.04, -time * 0.11) + big * 0.35).r;
    float billow = big * 0.55 + fine * 0.45;
    float edge = 0.62 + (billow - 0.5) * 0.9 - pow(abs(vUv.x - 0.5) * 2.0, 4.0) * 0.45;
    float alpha = 1.0 - smoothstep(edge - 0.12, edge + 0.06, vUv.y);
    if (alpha < 0.02) discard;
    vec3 color = mix(dustDark * 0.45, dustLight * 0.8, smoothstep(0.35, 0.7, billow + vUv.y * 0.25 - 0.08));
    vec2 heart = vec2((vUv.x - 0.5) * 3.2, (vUv.y - 0.04) * 4.0);
    float fire = exp(-dot(heart, heart)) * smoothstep(0.32, 0.72, fine) * (0.8 + 0.2 * sin(time * 9.0 + big * 20.0));
    color += vec3(4.0, 1.1, 0.15) * fire;
    gl_FragColor = vec4(mix(color, fogColor, haze(vDepth)), alpha);
    ${output}
  }
`;

export const puffVertex = /* glsl */ `
  attribute vec3 centre;
  attribute vec4 look;
  attribute float glow;
  uniform float time;
  varying vec2 vUv;
  varying vec3 vLook;
  varying float vDepth;
  varying float vGlow;
  varying float vHeight;
  void main() {
    float size = look.x;
    float seed = look.y;
    float spin = seed * 6.3 + time * (fract(seed * 7.0) - 0.5) * 0.8;
    vec2 corner = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * position.xy;
    vec4 view = viewMatrix * vec4(centre, 1.0);
    view.xy += corner * size;
    vHeight = centre.y + dot(corner * size, viewMatrix[1].xy);
    vUv = position.xy + 0.5;
    vDepth = -view.z;
    vLook = vec3(seed, look.z * smoothstep(1.5, 10.0, vDepth), look.w);
    vGlow = glow;
    gl_Position = projectionMatrix * view;
  }
`;

export const puffFragment = /* glsl */ `
  ${shared}
  varying vec2 vUv;
  varying vec3 vLook;
  varying float vDepth;
  varying float vGlow;
  varying float vHeight;
  void main() {
    float radius = length(vUv - 0.5) * 2.0;
    if (radius > 1.0) discard;
    vec2 at = vUv * 0.7 + vLook.x * vec2(3.1, 7.7);
    float billow = texture2D(noise, at + vec2(0.0, -time * 0.07)).r;
    float alpha = smoothstep(0.0, 0.45, 1.0 - radius - (0.55 - billow) * 1.3) * vLook.y * smoothstep(0.0, 1.6, vHeight);
    float lit = clamp((vUv.y - 0.5) * 0.8 + (billow - 0.5) * 2.2 + vLook.z, 0.0, 1.0);
    vec3 color = mix(dustDark, dustLight, lit);
    color += vec3(3.2, 0.9, 0.12) * vGlow * smoothstep(0.38, 0.75, billow) * (1.0 - radius);
    gl_FragColor = vec4(mix(color, fogColor, haze(vDepth)), alpha);
    ${output}
  }
`;

export const crackVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }
`;

export const crackFragment = /* glsl */ `
  uniform sampler2D noise;
  uniform float time;
  uniform float strength;
  uniform float travel;
  varying vec2 vUv;
  void main() {
    float along = travel + vUv.x;
    float wander = texture2D(noise, vec2(along * 0.045, vUv.y * 0.1)).r;
    float branch = texture2D(noise, vec2(along * 0.11, 0.37)).r;
    float main = 1.0 - smoothstep(0.01, 0.07, abs(vUv.y - wander * 1.6 + 0.3));
    float side = 1.0 - smoothstep(0.01, 0.04, abs(vUv.y - branch * 1.8 + 0.4));
    float reach = 1.0 - smoothstep(10.0, 45.0, vUv.x);
    float line = max(main, side * 0.7) * reach * strength;
    float heat = max(0.0, 1.0 - vUv.x / 30.0) * (0.75 + 0.25 * sin(time * 11.0 - along));
    vec3 color = vec3(3.5, 0.8, 0.08) * heat;
    gl_FragColor = vec4(color, line);
    ${output}
  }
`;

export const veilVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const veilFragment = /* glsl */ `
  uniform sampler2D noise;
  uniform float time;
  uniform float strength;
  uniform vec3 dustDark;
  uniform vec3 dustLight;
  varying vec2 vUv;
  void main() {
    vec2 centred = (vUv - 0.5) * 2.0;
    float edge = length(centred * vec2(0.85, 0.75));
    vec2 flow = centred / (0.4 + edge);
    float billow = texture2D(noise, flow * 0.45 + vec2(time * 0.11, -time * 0.23)).r;
    float alpha = smoothstep(0.55, 1.2, edge + (billow - 0.5) * 1.1) * strength;
    if (alpha < 0.01) discard;
    vec3 color = mix(dustDark, dustLight, smoothstep(0.3, 0.75, billow));
    gl_FragColor = vec4(color, alpha * 0.85);
    ${output}
  }
`;
