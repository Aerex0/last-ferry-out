export const SHAPES = { line: 0, shard: 1, cloud: 2 };

/** GLSL: light on whatever floats in the air, from the sky around it and from the headlights. */
export const AIR_LIGHT = /* glsl */ `
  uniform vec3 light;
  // Where the headlights are and how bright, and the direction in which they shine.
  uniform vec4 beam;
  uniform vec3 beamAlong;

  vec3 beamLight(vec3 at) {
    vec3 way = at - beam.xyz;
    float far = length(way);
    return vec3(0.86, 0.92, 1.0) * beam.w * smoothstep(0.9, 0.985, dot(way, beamAlong) / max(far, 0.01)) * pow(far + 10.0, -1.1);
  }
  vec3 airLight(vec3 at) {
    return light + beamLight(at);
  }
`;

/**
 * A particle is drawn from where it is to where it was when the shutter opened, so fast ones become streaks that run
 * towards the vanishing point. place: centre and width; sweep: that path and a seed; look: shape, age 0..1 and softness.
 */
export const particleVertex = /* glsl */ `
  attribute vec4 place;
  attribute vec4 tint;
  attribute vec4 sweep;
  attribute vec3 look;

  ${AIR_LIGHT}
  uniform vec3 lampColor;
  uniform vec4 lamp;
  uniform vec3 car;
  uniform float fogDensity;
  uniform float pixel;

  varying vec2 vSide;
  varying vec4 vTint;
  varying vec3 vLight;
  varying vec4 vLook;
  varying vec3 vView;
  varying vec3 vCar;
  varying float vHeight;
  varying float vFog;

  const float NEAREST = 0.35;
  const float THINNEST = 1.4;

  void main() {
    vec3 head = (viewMatrix * vec4(place.xyz, 1.0)).xyz;
    vec3 tail = head - mat3(viewMatrix) * sweep.xyz;
    if (tail.z > -NEAREST) tail = mix(head, tail, clamp((head.z + NEAREST) / (head.z - tail.z), 0.0, 1.0));
    float depth = -head.z;
    bool cloud = look.x > 1.5;

    vec2 path = tail.xy / tail.z - head.xy / head.z;
    float reach = length(path);
    vec2 along = reach > 1e-4 ? path / reach : vec2(1.0, 0.0);
    vec2 across = vec2(-along.y, along.x);
    float width = cloud ? place.w : max(place.w, THINNEST * pixel * depth);

    vSide = position.xy * 2.0;
    vView = mix(tail, head, position.x + 0.5);
    vView.xy += (along * vSide.x + across * vSide.y) * width * 0.5;
    gl_Position = depth > NEAREST && tint.a > 0.0 ? projectionMatrix * vec4(vView, 1.0) : vec4(0.0, 0.0, -2.0, 1.0);

    float nearFade = smoothstep(NEAREST, cloud ? 1.2 + place.w : 0.8, depth);
    vTint = vec4(tint.rgb, tint.a * nearFade * min(1.0, place.w / width));
    vHeight = (place.y + dot(viewMatrix[1].xyz, vView - head)) / (0.3 * place.w);
    vFog = 1.0 - exp(-fogDensity * fogDensity * depth * depth);
    vLook = vec4(look, sweep.w);
    vCar = (viewMatrix * vec4(car, 1.0)).xyz;
    vec3 toLamp = place.xyz - lamp.xyz;
    vLight = airLight(place.xyz) + lampColor * lamp.w / (1.0 + 2.5 * dot(toLamp, toLamp));
  }
`;

export const particleFragment = /* glsl */ `
  uniform sampler2D noise;
  uniform vec3 fogColor;
  uniform float glowing;

  varying vec2 vSide;
  varying vec4 vTint;
  varying vec3 vLight;
  varying vec4 vLook;
  varying vec3 vView;
  varying vec3 vCar;
  varying float vHeight;
  varying float vFog;

  /** Share of a cloud's density taken away where it would hide the car. */
  const float CLEAR_VIEW = 0.75;

  /** Signed distance to a chip of stone with five uneven sides; facet tells which side is nearest. */
  float shard(vec2 at, float seed, out float facet) {
    float reach = -1.0;
    for (int i = 0; i < 5; i++) {
      float side = float(i);
      float angle = side * 1.2566 + sin(seed * 41.0 + side * 2.4) * 0.5;
      float edge = dot(at, vec2(cos(angle), sin(angle))) - 0.5 - 0.35 * fract(sin(seed * 91.0 + side * 12.9) * 437.5);
      if (edge > reach) {
        reach = edge;
        facet = fract(side * 0.37 + seed);
      }
    }
    return reach;
  }

  float clearOfCar() {
    if (vView.z < vCar.z) return 1.0;
    vec2 aside = (vView.xy / vView.z * vCar.z - vCar.xy) / vec2(1.3, 0.75);
    return 1.0 - CLEAR_VIEW * (1.0 - smoothstep(0.6, 1.25, length(aside)));
  }

  void main() {
    float age = vLook.y;
    float seed = vLook.w;
    float turn = seed * 6.283 + (seed - 0.5) * age * 1.6;
    mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
    vec2 at = spin * vSide;
    vec3 billow = texture2D(noise, at * 0.19 + seed * vec2(3.1, 7.7)).rgb;

    float alpha = 1.0;
    float shade = 1.0;
    if (vLook.x > 1.5) {
      float thickness = 1.0 - length(vSide) - (0.62 - billow.r) * 1.7 - age * age * 0.45;
      vec2 slope = (billow.gb * 2.0 - 1.0) * spin;
      alpha = smoothstep(0.0, vLook.z, thickness) * smoothstep(0.0, 1.0, vHeight) * clearOfCar();
      shade = 0.4 + 1.1 * clamp(0.5 + 0.35 * vSide.y - 0.8 * slope.y, 0.0, 1.0);
    } else if (vLook.x > 0.5) {
      float facet = 0.0;
      alpha = 1.0 - smoothstep(-0.12, 0.0, shard(at, seed, facet));
      shade = 0.55 + 0.7 * facet;
    } else {
      vec2 inside = 1.0 - vSide * vSide;
      alpha = inside.y * (1.0 - pow(1.0 - inside.x, 3.0));
    }
    alpha *= vTint.a;
    if (alpha < 0.004) discard;

    vec3 color = vTint.rgb * shade * mix(vLight, vec3(1.0, 1.0 - 0.55 * age, 1.0 - 0.8 * age), glowing);
    color = mix(color, fogColor, vFog * (1.0 - glowing));
    float level = mix(1.0, max(0.001, max(color.r, max(color.g, color.b))), glowing);
    gl_FragColor = vec4(color / level, alpha * level * (1.0 - vFog * glowing));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
