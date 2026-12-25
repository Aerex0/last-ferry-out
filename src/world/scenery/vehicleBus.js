import * as THREE from 'three';
import { SURFACES } from '../../assets/manifest.js';
import { PHOTOS } from '../../hazards/photos.js';
import { createWrecks } from '../../hazards/vehicleModels.js';
import { cover, merge, paint } from '../geometry.js';

const RUBBER = { hex: '#1b1b1b', photo: 'concrete' };
const RIM = { hex: '#7d8183', gloss: 0.4 };
const HOLLOW = '#050505';
/** [radius, across] over a tyre and its rim, for a wheel of radius 1. */
const TYRE = [[0.6, -0.34], [0.92, -0.36], [0.99, -0.27], [1, 0], [0.99, 0.27], [0.92, 0.36], [0.62, 0.33]];
const DISH = [[0.64, 0.33], [0.6, 0.24], [0.5, 0.18], [0.16, 0.24], [0.01, 0.25]];
/** Segments of a wheel at each level of detail. */
const WHEEL_SIDES = [18, 10, 7];
const AXLES = { radius: 0.48, across: 1.12, along: [-3.6, 2.9] };

const turned = (profile, sides, look) =>
  paint(new THREE.LatheGeometry(profile.map(([radius, across]) => new THREE.Vector2(radius, across)), sides).rotateZ(-Math.PI / 2), look);

function wheel(sides) {
  const holes = Array.from({ length: 5 }, (_, i) => paint(new THREE.CircleGeometry(0.12, 5).rotateY(Math.PI / 2).translate(0.24, 0.36, 0).rotateX((i / 5) * Math.PI * 2), HOLLOW));
  return merge([turned(TYRE, sides, RUBBER), turned(DISH, sides, RIM), ...holes]);
}

const wheels = ({ radius, across, along }, sides) =>
  along.flatMap((z) => [-1, 1].map((side) => wheel(sides).scale(radius, radius, radius).rotateY(side < 0 ? Math.PI : 0).translate(side * across, radius, z)));

/** The look of an obstacle's vertex, whose `skin` is [shine, metalness, painted, glow]. */
function lookAt({ color, photo, skin }, i) {
  const surface = PHOTOS[photo.getZ(i)];
  return {
    photo: Object.keys(SURFACES).find((name) => SURFACES[name] === surface),
    hex: new THREE.Color().fromBufferAttribute(color, i).multiply(new THREE.Color(...surface.mean)).multiplyScalar(1 - skin.getY(i) * 0.85),
    gloss: Math.max(0, 1 - skin.getX(i) / 0.6),
    glow: Math.max(0, skin.getW(i)) / 5,
  };
}

function asProp({ attributes }) {
  const { position, normal } = attributes;
  const prop = paint(new THREE.BufferGeometry().setAttribute('position', position).setAttribute('normal', normal), '#ffffff');
  for (let i = 0; i < position.count; i += 3) cover(prop.attributes, i, i + 3, lookAt(attributes, i));
  return prop;
}

/** The bus that also blocks the road, as a prop for beside it, in three levels of detail. */
export function busLevels() {
  const { bus } = createWrecks();
  return WHEEL_SIDES.map((sides) => merge([asProp(bus), ...wheels(AXLES, sides)]));
}
