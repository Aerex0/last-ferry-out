const FALL_PARS = `
attribute vec4 aFall;
attribute vec4 aInfo;
attribute vec2 aSection;
uniform float uWaveS;
uniform float uPlayerS;
varying float vBroken;

mat2 turn(float angle) { return mat2(cos(angle), sin(angle), -sin(angle), cos(angle)); }

// aFall: pivot x, pivot z, road yaw, signed distance along the route (sign is the road side).
// aInfo.z leans over the road, aInfo.w collapses while the player is still approaching.
// aSection: height of the section's foot in local units, section index from the ground.
vec3 fallen(vec3 world) {
  float side = sign(aFall.w);
  float at = abs(aFall.w);
  float early = aInfo.w * smoothstep(at - 260.0, at - 70.0, uPlayerS);
  vBroken = 0.0;
  float progress = max(clamp((uWaveS - at + 90.0) / 130.0, 0.0, 1.0), early);
  float lean = aInfo.z * smoothstep(at - 230.0, at - 90.0, uPlayerS) * 0.2;
  float towardRoad = aInfo.w > 0.5 ? -0.35 : 1.0;

  if (progress + lean <= 0.0) return world;

  vec3 right = vec3(cos(aFall.z), 0.0, -sin(aFall.z));
  vec3 forward = vec3(-sin(aFall.z), 0.0, -cos(aFall.z));
  vec3 offset = world - vec3(aFall.x, 0.0, aFall.y);
  vec2 cut = vec2(dot(offset, right) * -side, offset.y);
  float along = dot(offset, forward);

  float order = aSection.y;
  float foot = instanceMatrix[3].y + aSection.x * length(instanceMatrix[1].xyz);
  float broken = smoothstep(0.12 * (2.0 - order), 1.0, progress);
  vBroken = max(broken, progress * progress);
  float tilt = broken * broken * (0.12 + order * 0.3) * towardRoad;
  float twist = fract(at * 0.37 + order * 0.61) - 0.5;
  cut.y -= foot;
  cut = turn(-tilt) * cut;
  cut.y += foot - broken * broken * (order * 13.0 + 4.0) - progress * progress * progress * 48.0;
  cut.x += broken * order * 2.5 * towardRoad;
  along += twist * broken * broken * (cut.y * 0.35 + 5.0);
  cut = turn(-(lean + progress * progress * 0.35 * towardRoad)) * cut;
  return vec3(aFall.x, cut.y, aFall.y) - right * cut.x * side + forward * along;
}`;

/** Makes an instanced material topple and break up as the collapse reaches it. */
export function projectFallen(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${FALL_PARS}`)
    .replace(
      '#include <project_vertex>',
      `vec4 fallenPosition = vec4(fallen((instanceMatrix * vec4(transformed, 1.0)).xyz), 1.0);
      vec4 mvPosition = viewMatrix * fallenPosition;
      gl_Position = projectionMatrix * mvPosition;`,
    )
    .replace(
      '#include <worldpos_vertex>',
      `#if defined(USE_SHADOWMAP) || defined(USE_ENVMAP) || NUM_SPOT_LIGHT_COORDS > 0
        vec4 worldPosition = fallenPosition;
      #endif`,
    );
}
