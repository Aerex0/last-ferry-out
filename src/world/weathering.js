/** Dust settles on whatever faces up in dry zones, rain wets it in the others. `share` is how much dust sticks. */
export const WEATHERING_PARS = `
uniform float uWetness;
uniform float uDust;

void weather(inout vec3 colour, inout float rough, float upward, float share) {
  float dusty = uDust * smoothstep(0.05, 0.75, upward) * share;
  colour = mix(colour, vec3(0.4, 0.31, 0.2), dusty);
  rough = mix(rough, 0.95, dusty);
  float soaked = uWetness * smoothstep(-0.4, 0.7, upward);
  colour *= 1.0 - soaked * 0.4;
  rough = mix(rough, min(rough, 0.45), soaked * 0.7);
}`;
