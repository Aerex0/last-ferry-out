/** Motion blur, aberration, anti-aliasing, tone map, grade, vignette, grain and sRGB in one pass. */
export const FINAL_SHADER = /* glsl */ `
  uniform sampler2D scene;
  uniform sampler2D bloom;
  uniform vec2 texel;
  uniform float bloomStrength;
  uniform float blur;
  uniform float aberration;
  uniform float danger;
  uniform float time;
  uniform vec3 tint;
  uniform float saturation;
  uniform float contrast;
  varying vec2 vUv;

  const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
  const int BLUR_TAPS = 6;

  float edgeLuma(vec3 color) {
    float value = dot(color, LUMA);
    return sqrt(value / (1.0 + value));
  }

  vec3 antiAliased(vec2 uv) {
    vec3 centre = texture2D(scene, uv).rgb;
    float m = edgeLuma(centre);
    float nw = edgeLuma(texture2D(scene, uv + vec2(-1.0, 1.0) * texel * 0.5).rgb);
    float ne = edgeLuma(texture2D(scene, uv + vec2(1.0, 1.0) * texel * 0.5).rgb);
    float sw = edgeLuma(texture2D(scene, uv + vec2(-1.0, -1.0) * texel * 0.5).rgb);
    float se = edgeLuma(texture2D(scene, uv + vec2(1.0, -1.0) * texel * 0.5).rgb);
    float low = min(m, min(min(nw, ne), min(sw, se)));
    float high = max(m, max(max(nw, ne), max(sw, se)));
    if (high - low < max(0.03, high * 0.1)) return centre;
    vec2 along = vec2((sw + se) - (nw + ne), (nw + sw) - (ne + se));
    along /= min(abs(along.x), abs(along.y)) + max((nw + ne + sw + se) * 0.03, 0.008);
    along = clamp(along, -6.0, 6.0) * texel;
    return 0.5 * (texture2D(scene, uv - along / 6.0).rgb + texture2D(scene, uv + along / 6.0).rgb);
  }

  vec3 filmic(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  void main() {
    vec2 fromCentre = vUv - vec2(0.5, 0.52);
    float car = length((vUv - vec2(0.5, 0.3)) * vec2(1.25, 1.7));
    float edge = smoothstep(0.14, 0.75, length(fromCentre)) * smoothstep(0.18, 0.5, car);

    vec3 color = antiAliased(vUv);

    float reach = blur * edge;
    if (reach > 0.001) {
      float jitter = hash(gl_FragCoord.xy);
      for (int i = 0; i < BLUR_TAPS; i++) {
        float t = (float(i) + jitter) / float(BLUR_TAPS);
        color += texture2D(scene, vUv - fromCentre * reach * t).rgb;
      }
      color /= float(BLUR_TAPS + 1);
    }

    if (aberration > 0.0001) {
      vec2 shift = fromCentre * aberration * edge;
      color.r += texture2D(scene, vUv - shift).r - texture2D(scene, vUv).r;
      color.b += texture2D(scene, vUv + shift).b - texture2D(scene, vUv).b;
      color = max(color, 0.0);
    }

    color += texture2D(bloom, vUv).rgb * bloomStrength;
    color = filmic(color * tint * 0.9);

    color = mix(vec3(dot(color, LUMA)), color, saturation);
    color = pow(color, vec3(1.0 / 2.2));
    color = clamp((color - 0.45) * contrast + 0.45, 0.0, 1.0);

    float corner = smoothstep(0.32, 0.85, length(vUv - 0.5));
    color *= 1.0 - corner * (0.38 + danger * 0.3);
    color += vec3(0.32, 0.09, 0.0) * corner * danger * danger;

    color += (hash(gl_FragCoord.xy + fract(time) * 431.0) - 0.5) * 0.035;
    gl_FragColor = vec4(color, 1.0);
  }
`;
