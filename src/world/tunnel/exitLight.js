import * as THREE from 'three';
import { smoothstep } from '../../core/math.js';
import { SECTION } from '../tunnelSection.js';
import { metresOf, TUNNEL } from './course.js';
import { bend, createSite } from './site.js';

/** The glare begins to give way to what lies outside this many metres before the mouth, and is gone at the second number. */
const CLEARS = [95, 4];

const createMaterial = ({ uTime, uNoise }) =>
  new THREE.ShaderMaterial({
    uniforms: { uTime, uNoise, uStrength: { value: 0 } },
    vertexShader: `
      attribute vec2 aAt;
      varying vec2 vAt;
      void main() {
        vAt = aAt;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform float uStrength;
      uniform sampler2D uNoise;
      varying vec2 vAt;
      void main() {
        float gusts = texture2D(uNoise, vec2(vAt.x / 37.0 - uTime * 0.13, vAt.y / 21.0)).r;
        float streaks = texture2D(uNoise, vec2(vAt.x / 53.0 - uTime * 0.24, vAt.y / 6.0)).g;
        float sun = exp(-dot(vAt - vec2(-4.5, 6.0), vAt - vec2(-4.5, 6.0)) / 26.0);
        // From the car the horizon stands as high as the eye; above it a street front fades into the haze on the right.
        float ground = smoothstep(1.8, 1.4, vAt.y);
        float roof = 1.7 + 2.8 * fract(sin(floor(vAt.x * 0.9 + 3.0) * 12.9898) * 43758.5) * smoothstep(-1.0, 6.0, vAt.x);
        float front = smoothstep(roof + 0.08, roof - 0.08, vAt.y) * (1.0 - ground);
        vec3 light = vec3(0.92, 0.7, 0.46) * (0.62 + 0.7 * gusts) + vec3(1.0, 0.82, 0.55) * sun;
        light *= 1.0 - 0.3 * front - 0.6 * ground;
        gl_FragColor = vec4(light, uStrength * (0.72 + 0.28 * streaks));
      }`,
    transparent: true,
    depthWrite: false,
  });

/** Seen from the dark, the mouth of the tunnel is a blaze of daylight and blowing sand; it clears on the way there. */
export function createExitLight(ctx, uniforms) {
  const outline = new THREE.ShapeGeometry(new THREE.Shape(SECTION.map(([x, y]) => new THREE.Vector2(x, y))));
  const { position } = outline.attributes;
  outline.setAttribute('aAt', new THREE.Float32BufferAttribute(Array.from({ length: position.count }, (_, i) => [position.getX(i), position.getY(i)]).flat(), 2));
  const material = createMaterial(uniforms);
  const glare = new THREE.Mesh(bend(ctx.track, TUNNEL.length, outline), material);
  glare.renderOrder = 1;
  const site = createSite(ctx, glare, { from: TUNNEL.length, to: TUNNEL.length });
  return {
    update(playerS) {
      site.update(playerS);
      material.uniforms.uStrength.value = smoothstep(CLEARS[1], CLEARS[0], TUNNEL.length - metresOf(playerS));
      glare.visible &&= material.uniforms.uStrength.value > 0;
    },
  };
}
