import { clamp, lerp, smoothstep } from '../core/math.js';

const DISPLAY_GAMMA = 2.2;
const MIDTONE_LEAN = 0.5;
/** Tint of the shadows, and what is added to it where the light is warm, so that the darks stand apart from it. */
const SHADOW_TINT = [-0.01, 0, 0.012];
const COOLING = [-0.03, 0.012, 0.06];
/** What is taken off the darks: a little everywhere, and a share of the grey that haze brighter than `haze` lays on them. */
const BLACK = { least: 0.02, haze: 0.2, share: 0.3 };
/** Brightness above which contrast lightens and below which it darkens, for haze from black to bright. */
const PIVOT = { dark: 0.2, bright: 0.5, haze: 0.45 };
/** How far the darkest tones are raised in a dim zone under the open sky; black itself stays black. */
const OPENING = 1.4;
const ACCENT = 1.6;
/** Evening comes as the sun sinks between these heights, in radians, and goes as clouds take its strength away. */
const EVENING = { low: 0.12, high: 0.32, weak: 0.4, strong: 3 };

export const createGrade = () => ({
  black: 0, accent: 1, lift: [0, 0, 0], power: [1, 1, 1], gain: [1, 1, 1], saturation: 1, contrast: 0, pivot: 0.5, opening: 0,
  evening: 0,
});

/**
 * Turns a zone's look into a lift / gamma / gain grade: the tint colours the lights fully and the midtones in part.
 * A dim zone keeps its shadows open, so that obstacles stay visible in them. Under a cold sky the few warm things
 * (fire, lamps, brick, paint) gain colour against it, and in the evening the bright tones turn deep and rich.
 */
export function updateGrade(grade, atmosphere) {
  const { gradeTint, gradeSaturation, gradeContrast, fogColor, enclosed, sunElevation, sunIntensity } = atmosphere;
  const mean = (gradeTint[0] + gradeTint[1] + gradeTint[2]) / 3;
  const warmth = fogColor[0] - fogColor[2];
  const brightness = clamp(fogColor[1] / PIVOT.haze, 0, 1);
  for (let i = 0; i < 3; i++) {
    const cast = gradeTint[i] / mean - 1;
    grade.gain[i] = gradeTint[i] ** DISPLAY_GAMMA;
    grade.power[i] = 1 / (DISPLAY_GAMMA * (1 + cast * MIDTONE_LEAN));
    grade.lift[i] = SHADOW_TINT[i] + COOLING[i] * Math.max(0, warmth);
  }
  grade.saturation = gradeSaturation;
  grade.accent = 1 + ACCENT * Math.max(0, -warmth);
  grade.black = Math.max(BLACK.least, (fogColor[1] - BLACK.haze) * BLACK.share);
  grade.contrast = (gradeContrast - 1) * 3;
  grade.pivot = lerp(PIVOT.dark, PIVOT.bright, brightness);
  grade.opening = OPENING * (1 - brightness) * (1 - enclosed);
  const sunk = 1 - smoothstep(EVENING.low, EVENING.high, sunElevation);
  grade.evening = sunk * smoothstep(EVENING.weak, EVENING.strong, sunIntensity) * (1 - enclosed);
  return grade;
}
