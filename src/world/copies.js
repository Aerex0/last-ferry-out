import * as THREE from 'three';

/** Many copies of one shape: `items` are { matrix, tint }, `attributes` name a function that gives the numbers of an item. */
export function createCopies(geometry, material, items, attributes) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  for (const [name, read] of Object.entries(attributes)) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap(read)), read(items[0]).length));
  items.forEach(({ matrix, tint }, i) => {
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, tint);
  });
  return { mesh, items };
}
