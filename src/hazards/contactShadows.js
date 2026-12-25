import * as THREE from 'three';

const CAPACITY = 60;
const MARGIN = 0.45;

const vertexShader = /* glsl */ `
  attribute float darkness;
  varying vec2 vPlace;
  varying vec2 vSize;
  varying float vDarkness;
  void main() {
    vSize = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
    vPlace = uv * 2.0 - 1.0;
    vDarkness = darkness;
    gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec2 vPlace;
  varying vec2 vSize;
  varying float vDarkness;
  void main() {
    vec2 fromEdge = (1.0 - abs(vPlace)) * vSize;
    vec2 soft = smoothstep(0.0, ${(MARGIN * 1.7).toFixed(2)}, fromEdge);
    gl_FragColor = vec4(vec3(0.0), soft.x * soft.y * vDarkness);
  }
`;

/** Dark, soft ground under everything heavy, so it stands on the road instead of floating over it. */
export function createContactShadows(scene) {
  const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const darkness = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY), 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('darkness', darkness);
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    // Darkens the road without touching its alpha, which tells the post-processing how bare and bright a surface is.
    blending: THREE.CustomBlending,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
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

    /** pose: where the obstacle stands; halfWidth and halfLength in its own frame. */
    add(pose, halfWidth, halfLength, value = 0.62) {
      if (mesh.count === CAPACITY) return;
      matrix.copy(pose).scale(size.set(halfWidth + MARGIN, 1, halfLength + MARGIN));
      matrix.elements[13] = 0.02;
      mesh.setMatrixAt(mesh.count, matrix);
      darkness.setX(mesh.count, value);
      mesh.count += 1;
    },

    end() {
      mesh.instanceMatrix.needsUpdate = true;
      darkness.needsUpdate = true;
    },
  };
}
