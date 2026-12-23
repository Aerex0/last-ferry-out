import * as THREE from 'three';
import { float } from './glslNumber.js';
import { createGrade, updateGrade } from './grade.js';

const SIZE = 32;

/** Scene light from 0 to infinity runs over 0..1, with most of the room for the darks. */
export const LOOK_UP = /* glsl */ `
  uniform sampler2D colorTable;

  vec3 filmColor(vec3 light) {
    vec3 at = light * inversesqrt(light * (light + 1.0) + 0.000001) * ${float(SIZE - 1)};
    float slice = floor(at.b);
    vec2 cell = vec2((at.r + 0.5) / ${float(SIZE)} + slice, at.g + 0.5) / ${float(SIZE)};
    vec3 below = texture2D(colorTable, cell).rgb;
    vec3 above = texture2D(colorTable, cell + vec2(${float(1 / SIZE)}, 0.0)).rgb;
    return mix(below, above, at.b - slice);
  }
`;

/**
 * Filmic curve and grade. The plain curve per channel has the density of film but turns fire yellow and red lamps
 * orange, so a second one runs on the brightest channel, keeps the hue and fades only light far beyond white to white;
 * the purer the colour, the more it counts. Power includes the display encoding, what follows it works on display values.
 */
const TABLE = /* glsl */ `
  uniform vec3 lift;
  uniform vec3 power;
  uniform vec3 gain;
  uniform float black;
  uniform float accent;
  uniform float zoneSaturation;
  uniform float contrast;
  uniform float pivot;
  uniform float opening;
  uniform float evening;
  uniform float saturation;

  float brightest(vec3 color) {
    return max(color.r, max(color.g, color.b));
  }

  vec3 toneMap(vec3 color) {
    float peak = brightest(color) + 0.0001;
    vec4 x = vec4(color, peak);
    vec4 curved = min((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 1.0);
    float whiteness = 1.0 - 1.0 / (1.0 + 0.12 * max(peak - 1.4, 0.0));
    vec3 sameHue = mix(color / peak, vec3(1.0), whiteness) * curved.a;
    float purity = 1.0 - min(color.r, min(color.g, color.b)) / peak;
    return mix(curved.rgb, sameHue, mix(0.3, 0.8, smoothstep(0.5, 0.95, purity)));
  }

  vec3 grade(vec3 color) {
    color = pow(color * gain, power);
    color = (color - black) / (1.0 - black) + lift * (1.0 - color);
    // Strong colours are spared the muting of the zone.
    float chroma = brightest(color) - min(color.r, min(color.g, color.b));
    float warmth = clamp((color.r - color.b) * 3.0, 0.0, 1.0);
    float richness = mix(zoneSaturation, mix(1.0, accent, warmth), smoothstep(0.08, 0.45, chroma));
    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = clamp(mix(vec3(luma), color, richness * saturation), 0.0, 1.0);
    color += 2.0 * contrast * color * (1.0 - color) * (color - pivot);
    // White stays white, so that the sun stands out from a deep evening sky.
    color = mix(color, pow(color, vec3(1.7)), evening * smoothstep(0.3, 0.7, luma));
    return color + opening * color * pow(1.0 - color, vec3(4.0));
  }

  void main() {
    vec2 cell = floor(gl_FragCoord.xy);
    vec3 at = vec3(mod(cell.x, ${float(SIZE)}), cell.y, floor(cell.x / ${float(SIZE)})) / ${float(SIZE - 1)};
    vec3 light = min(at * at / max(1.0 - at * at, 0.0001), 64.0);
    gl_FragColor = vec4(grade(toneMap(light)), 1.0);
  }
`;

/** The picture's whole colour treatment for every possible scene colour, so that using it costs two texture reads. */
export function createColorTable(pass) {
  const target = new THREE.WebGLRenderTarget(SIZE * SIZE, SIZE, { depthBuffer: false });
  const grade = createGrade();
  const material = pass.material({
    name: 'color table',
    fragmentShader: TABLE,
    uniforms: {
      lift: { value: grade.lift },
      power: { value: grade.power },
      gain: { value: grade.gain },
      black: { value: 0 },
      accent: { value: 1 },
      zoneSaturation: { value: 1 },
      contrast: { value: 0 },
      pivot: { value: 0.5 },
      opening: { value: 0 },
      evening: { value: 0 },
      saturation: { value: 1 },
    },
  });

  return {
    texture: target.texture,
    render({ saturation }, atmosphere) {
      updateGrade(grade, atmosphere);
      material.uniforms.black.value = grade.black;
      material.uniforms.accent.value = grade.accent;
      material.uniforms.zoneSaturation.value = grade.saturation;
      material.uniforms.contrast.value = grade.contrast;
      material.uniforms.pivot.value = grade.pivot;
      material.uniforms.opening.value = grade.opening;
      material.uniforms.evening.value = grade.evening;
      material.uniforms.saturation.value = saturation;
      pass.render(material, target);
    },
  };
}
