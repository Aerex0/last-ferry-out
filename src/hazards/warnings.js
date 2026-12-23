import * as THREE from 'three';

const CAPACITY = 12;
/** Drawn long like lettering painted on a road, so it still reads as a ring from a low seat. */
const STRETCH = 6;

const vertexShader = /* glsl */ `
  attribute float progress;
  varying vec2 vPlace;
  varying float vProgress;
  void main() {
    vPlace = uv * 2.0 - 1.0;
    vProgress = progress;
    gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec2 vPlace;
  varying float vProgress;
  void main() {
    float radius = length(vPlace);
    float reach = mix(0.35, 0.85, vProgress);
    float shadow = (1.0 - smoothstep(reach * 0.4, reach, radius)) * mix(0.3, 0.8, vProgress);
    float ring = smoothstep(0.72, 0.8, radius) * (1.0 - smoothstep(0.93, 1.0, radius));
    float closing = mix(1.0, 0.1, vProgress);
    ring += 0.7 * (1.0 - smoothstep(0.02, 0.09, abs(radius - closing)));
    float pulse = 0.6 + 0.4 * sin(vProgress * vProgress * 46.0);
    float glow = clamp(ring * pulse, 0.0, 1.0) * smoothstep(0.0, 0.15, vProgress);
    gl_FragColor = vec4(vec3(6.0, 0.7, 0.08) * glow, max(glow * 0.9, shadow));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Where a falling piece will hit: its growing shadow inside a closing red ring. */
export function createWarnings(scene) {
  const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const progress = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY), 1);
  geometry.setAttribute('progress', progress);
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    // The ring adds its glow to the scene's alpha, which marks light sources.
    blending: THREE.CustomBlending,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.count = 0;
  scene.add(mesh);
  const matrix = new THREE.Matrix4();
  const size = new THREE.Vector3();

  return {
    begin() {
      mesh.count = 0;
    },

    /** progress runs from 0 to 1 at the moment of impact. */
    add(position, yaw, radius, value) {
      if (mesh.count === CAPACITY) return;
      matrix.makeRotationY(yaw).scale(size.set(radius, 1, radius * STRETCH)).setPosition(position);
      mesh.setMatrixAt(mesh.count, matrix);
      progress.setX(mesh.count, value);
      mesh.count += 1;
    },

    end() {
      mesh.instanceMatrix.needsUpdate = true;
      progress.needsUpdate = true;
    },
  };
}
