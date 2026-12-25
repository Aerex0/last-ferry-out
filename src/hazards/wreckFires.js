import * as THREE from 'three';

const CAPACITY = 24;
/** Flames of one wreck: where they stand in its frame, and how wide and tall they are. */
const FLAMES = [
  { at: [0.1, 0.8, -1.35], width: 1.5, height: 1.75 },
  { at: [-0.35, 0.85, -0.7], width: 1, height: 1.15 },
  { at: [0.3, 0.75, 0.35], width: 0.9, height: 1.3 },
];

const vertexShader = /* glsl */ `
  attribute float seed;
  varying vec2 vPlace;
  varying float vSeed;
  #include <fog_pars_vertex>
  void main() {
    vPlace = uv;
    vSeed = seed;
    vec4 mvPosition = viewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
    vec3 up = viewMatrix[1].xyz;
    mvPosition.xyz += vec3(position.x * instanceMatrix[0].x, 0.0, 0.0) + up * uv.y * instanceMatrix[1].y;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D noise;
  uniform float time;
  varying vec2 vPlace;
  varying float vSeed;
  #include <fog_pars_fragment>
  void main() {
    float side = vPlace.x * 2.0 - 1.0;
    float up = vPlace.y;
    vec2 wind = texture2D(noise, vec2(vSeed, up * 0.35 - time * 0.55)).gb - 0.5;
    float tongues = texture2D(noise, vec2(vPlace.x * 0.75 + wind.x * 0.5 + vSeed, up * 0.5 - time * 0.95)).r;
    float licks = texture2D(noise, vec2(vPlace.x * 1.9 - vSeed, up * 1.1 - time * 1.8)).r;
    float narrowing = 1.0 - abs(side + wind.x * up * 1.4) * (1.0 + up * 1.6);
    float heat = narrowing * 1.25 - up * 0.95 + (tongues * 0.7 + licks * 0.4 - 0.5) * 1.9;
    heat = clamp(heat, 0.0, 1.0) * smoothstep(0.0, 0.18, up + (licks - 0.5) * 0.2);
    vec3 colour = mix(vec3(1.0, 0.11, 0.008), vec3(1.0, 0.56, 0.14), heat * heat) * heat * 4.4;
    gl_FragColor = vec4(colour, smoothstep(0.03, 0.4, heat));
    #include <fog_fragment>
  }
`;

/** Flames standing on burning wrecks, all in one draw call: refilled each frame between begin() and end(). */
export function createWreckFires({ scene }, uniforms) {
  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: CAPACITY }, (_, i) => (i * 0.381) % 1), 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), noise: uniforms.uNoise, time: uniforms.uTime },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.layers.enable(1);
  mesh.count = 0;
  scene.add(mesh);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();

  return {
    begin() {
      mesh.count = 0;
    },

    add(pose) {
      if (mesh.count + FLAMES.length > CAPACITY) return;
      for (const { at, width, height } of FLAMES) {
        position.fromArray(at).applyMatrix4(pose);
        mesh.setMatrixAt(mesh.count, matrix.makeScale(width, height, 1).setPosition(position));
        mesh.count += 1;
      }
    },

    end() {
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
