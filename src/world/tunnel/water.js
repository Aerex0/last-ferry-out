import * as THREE from 'three';
import { createRandom, lerp } from '../../core/math.js';
import { merge } from '../geometry.js';
import { patchMaterial } from '../patchMaterial.js';
import { HOLE, holeEdge } from './hole.js';

const GRAVITY = 9.8;
const SIDES = 9;

/** Water that falls in strands and tears into drops on its way. aFlow: metres around the jet and along it. */
export function createWaterMaterial(uniforms) {
  const material = new THREE.MeshLambertMaterial({ color: '#c3d0d3', transparent: true, depthWrite: false, side: THREE.DoubleSide });
  return patchMaterial(material, 'falling-water', uniforms, (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aFlow;\nvarying vec2 vFlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = aFlow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform sampler2D uNoise;\nvarying vec2 vFlow;')
      .replace(
        '#include <map_fragment>',
        `float strands = texture2D(uNoise, vec2(vFlow.x / 2.3, vFlow.y / 26.0 - uTime * 0.3)).r;
        float drops = texture2D(uNoise, vec2(vFlow.x / 0.7, vFlow.y / 5.5 - uTime * 1.5)).g;
        float torn = smoothstep(0.0, 9.0, vFlow.y) * 0.16;
        float seen = smoothstep(0.05, 0.6, abs(dot(normalize(vNormal), normalize(vViewPosition))));
        diffuseColor.a = smoothstep(0.4 + torn, 0.72 + torn, strands * 0.55 + drops * 0.5) * seen * 0.8;`,
      );
  });
}

/** A jet that leaves `from` with a `push` along x and falls `drop` metres, `radius` thick at first and at last, `flat` as deep as wide. */
function jet({ from: [x, y, z], push, drop, radius, flat = 1 }) {
  const seconds = Math.sqrt((2 * drop) / GRAVITY);
  const path = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => {
    const t = (seconds * i) / 8;
    return new THREE.Vector3(x + push * t, y - (GRAVITY * t * t) / 2, z);
  }));
  const steps = 16;
  const tube = new THREE.TubeGeometry(path, steps, 1, SIDES).toNonIndexed();
  const { position, uv } = tube.attributes;
  const flow = new THREE.BufferAttribute(new Float32Array(position.count * 2), 2);
  const vertex = new THREE.Vector3();
  const length = path.getLength();
  for (let i = 0; i < position.count; i++) {
    const share = uv.getX(i);
    const centre = path.getPointAt(share);
    const width = lerp(...radius, share);
    vertex.fromBufferAttribute(position, i).sub(centre).multiplyScalar(width);
    position.setXYZ(i, centre.x + vertex.x * flat, centre.y + vertex.y, centre.z + vertex.z);
    flow.setXY(i, uv.getY(i) * width * 6.28, share * length);
  }
  tube.deleteAttribute('uv');
  return tube.setAttribute('aFlow', flow);
}

/** Water out of a burst main on the slope to the right of the road; it lands on the walkway. */
export const mainBurst = () => merge([
  jet({ from: [0, 0, 0], push: -2.6, drop: 8.8, radius: [0.34, 0.8] }), jet({ from: [0, 0.1, 0.1], push: -2.9, drop: 8.8, radius: [0.22, 0.5] }), jet({ from: [0, -0.1, -0.1], push: -2.1, drop: 8.8, radius: [0.2, 0.7] }),
]);

/** Water that runs in from above and falls off the edge of a hole in the vault, seven metres deep. */
export function cascade() {
  const random = createRandom(13);
  return merge([0.5, 0.95, 1.35, 2.3, 2.75, 4.2, 5.6].map((angle) => {
    const reach = holeEdge(angle) * 0.97;
    const [x, z] = [Math.sin(angle) * HOLE.across * reach, -Math.cos(angle) * HOLE.along * reach];
    const width = 0.1 + random() * 0.24;
    return jet({ from: [x, 0.05, z], push: (random() - 0.5) * 0.5, drop: 7.2, radius: [width, width * 1.7], flat: 0.45 });
  }));
}
