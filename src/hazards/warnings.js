import * as THREE from 'three';

const CAPACITY = 12;

const vertexShader = /* glsl */ `
  attribute float progress;
  varying vec2 vUv;
  varying float vProgress;
  void main() {
    vUv = uv * 2.0 - 1.0;
    vProgress = progress;
    gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec2 vUv;
  varying float vProgress;
  void main() {
    float radius = length(vUv);
    float shadowRadius = mix(0.3, 0.82, vProgress);
    float shadow = (1.0 - smoothstep(shadowRadius * 0.6, shadowRadius, radius)) * mix(0.45, 0.85, vProgress);
    float ring = smoothstep(0.76, 0.84, radius) * (1.0 - smoothstep(0.94, 1.0, radius));
    float closing = mix(1.0, shadowRadius, vProgress);
    ring += 0.5 * (1.0 - smoothstep(0.0, 0.05, abs(radius - closing)));
    float pulse = 0.65 + 0.35 * sin(vProgress * vProgress * 40.0);
    float glow = clamp(ring * pulse, 0.0, 1.0);
    vec3 color = vec3(2.2, 0.35, 0.04) * glow;
    gl_FragColor = vec4(color, max(glow * 0.85, shadow));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Ground markers under falling debris: a darkening shadow inside a faint red-orange ring. */
export function createWarnings(scene) {
  const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const progress = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY), 1);
  geometry.setAttribute('progress', progress);
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.count = 0;
  mesh.visible = false;
  scene.add(mesh);
  const matrix = new THREE.Matrix4();

  return {
    begin() {
      mesh.count = 0;
    },

    add(position, radius, value) {
      if (mesh.count >= CAPACITY) return;
      matrix.makeScale(radius, 1, radius).setPosition(position);
      mesh.setMatrixAt(mesh.count, matrix);
      progress.setX(mesh.count, value);
      mesh.count += 1;
    },

    end() {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      progress.needsUpdate = true;
    },
  };
}
