import * as THREE from 'three';

const SPOT_INTENSITY = 90;
const CONE_LENGTH = 14;

function radialTexture(shape) {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size) * 2 - 1;
      const v = ((y + 0.5) / size) * 2 - 1;
      data.set([255, 255, 255, Math.round(255 * shape(u, v))], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function groundDecal(width, length, texture, options) {
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, ...options });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2), material);
  mesh.renderOrder = 1;
  return mesh;
}

const softBox = (u, v) => Math.max(0, 1 - Math.hypot(Math.max(0, Math.abs(u) - 0.45) / 0.55, Math.max(0, Math.abs(v) - 0.6) / 0.4));
const softSpot = (u, v) => Math.max(0, 1 - Math.hypot(u, v)) ** 2;

function lightCones() {
  const positions = [];
  const colors = [];
  const indices = [];
  const sides = 14;
  for (const x of [-0.6, 0.6]) {
    const first = positions.length / 3;
    for (let i = 0; i <= sides; i++) {
      const angle = (i / sides) * Math.PI * 2;
      positions.push(x + Math.cos(angle) * 0.07, 0.55 + Math.sin(angle) * 0.04, -2.2);
      positions.push(x * 1.8 + Math.cos(angle) * 1.5, 0.55 + Math.sin(angle) * 0.5, -2.2 - CONE_LENGTH);
      colors.push(1, 1, 1, 0, 0, 0);
    }
    for (let i = 0; i < sides; i++) {
      const a = first + i * 2;
      indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const material = new THREE.MeshBasicMaterial({
    color: 0xbcd6ff,
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return new THREE.Mesh(geometry, material);
}

/** Headlights, tail light spill and contact shadow, all in car space. */
export function createCarLighting() {
  const object = new THREE.Group();
  const spots = [-0.62, 0.62].map((x) => {
    const spot = new THREE.SpotLight(0xdbe9ff, 0, 75, 0.42, 0.55, 1.1);
    spot.position.set(x, 0.6, -2.15);
    spot.target.position.set(x * 2, 0, -22);
    object.add(spot, spot.target);
    return spot;
  });

  const rear = new THREE.PointLight(0xff1a20, 1.5, 7, 1.6);
  rear.position.set(0, 0.4, 2.85);

  const cones = lightCones();
  const glow = groundDecal(3.4, 3.6, radialTexture(softSpot), { color: 0xff1420, blending: THREE.AdditiveBlending });
  glow.position.set(0, 0.025, 3.3);
  const shadow = groundDecal(2.5, 5.2, radialTexture(softBox), { color: 0x000000 });
  shadow.position.y = 0.015;
  object.add(rear, cones, glow, shadow);

  const update = (player, atmosphere) => {
    const { headlights, wetness, dust } = atmosphere;
    for (const spot of spots) spot.intensity = SPOT_INTENSITY * headlights;
    cones.material.opacity = headlights * (0.022 + dust * 0.06);
    cones.visible = cones.material.opacity > 0.005;

    const braking = 1 + player.brake * 2;
    rear.intensity = 1.4 * braking;
    glow.material.opacity = Math.min(1, wetness * 0.32 * braking) * Math.max(0, 1 - player.y);
    shadow.material.opacity = 0.75 * Math.max(0, 1 - player.y * 0.45);
  };

  return { object, update };
}
