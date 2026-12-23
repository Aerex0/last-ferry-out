import * as THREE from 'three';

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/** One oversized triangle and the materials drawn with it. Blended materials add to what the target already holds. */
export function createFullscreenPass(renderer) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new THREE.Mesh(geometry);
  mesh.frustumCulled = false;
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  return {
    material: (options) =>
      new THREE.ShaderMaterial({ vertexShader: VERTEX, depthTest: false, depthWrite: false, ...options }),
    additive: { blending: THREE.AdditiveBlending, transparent: true },
    render(material, target) {
      mesh.material = material;
      renderer.autoClear = !material.transparent;
      renderer.setRenderTarget(target);
      renderer.render(mesh, camera);
      renderer.autoClear = true;
    },
  };
}
