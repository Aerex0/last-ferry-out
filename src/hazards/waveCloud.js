import * as THREE from 'three';
import { cloudFragment, cloudVertex } from './waveShaders.js';

const COLUMNS = 160;
const ROWS = 72;
/**
 * The cloud rolls in three ridges, the far ones first and higher. In metres: how far behind the front, height, size of
 * the heads, and the height up to which the ridge before it keeps the light away.
 */
const RIDGES = [
  [62, 88, 34, 50],
  [27, 60, 25, 22],
  [0, 34, 17, -12],
];
/** Every ridge is drawn twice: a solid core that nothing shines through, and its soft skin. */
const LAYERS = RIDGES.flatMap((ridge) => [{ ridge, core: 1 }, { ridge, core: 0 }]);

/** A grid from -1 to 1 across and 0 to 1 up; its rows run from the top down, so that near parts are drawn over far ones. */
function createGrid() {
  const position = [];
  const index = [];
  for (let row = 0; row <= ROWS; row++) {
    for (let column = 0; column <= COLUMNS; column++) position.push((column / COLUMNS) * 2 - 1, 1 - row / ROWS, 0);
  }
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const a = row * (COLUMNS + 1) + column;
      const b = a + COLUMNS + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('ridge', new THREE.InstancedBufferAttribute(new Float32Array(LAYERS.flatMap(({ ridge }) => ridge)), 4));
  geometry.setAttribute('core', new THREE.InstancedBufferAttribute(new Float32Array(LAYERS.map(({ core }) => core)), 1));
  geometry.setIndex(index);
  geometry.instanceCount = LAYERS.length;
  return geometry;
}

/** The boiling body of the collapse: a surface of round heads that swell, climb and roll over the roofs. */
export function createWaveCloud(uniforms) {
  const mesh = new THREE.Mesh(
    createGrid(),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: cloudVertex,
      fragmentShader: cloudFragment,
      side: THREE.DoubleSide,
      transparent: true,
      fog: true,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.layers.enable(1);
  return mesh;
}
