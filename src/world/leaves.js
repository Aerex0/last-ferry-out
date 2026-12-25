import * as THREE from 'three';
import { createRandom } from '../core/math.js';
import { patchMaterial } from './patchMaterial.js';

const SIZE = 512;
/** Where each print lies on the sheet, as shares of its width. */
export const LEAF_PRINTS = { bunch: { left: 0, width: 0.5 }, litter: { left: 0.5, width: 0.5 } };

/** One leaf with its stalk at the origin, pointing along +x. `bright` 0 to 1, `warmth` turns it from green to brown. */
function drawLeaf(context, x, y, length, angle, bright, warmth) {
  const tone = (gain) => `rgb(${Math.min(255, 226 * bright * gain)}, ${Math.min(255, (222 - warmth * 52) * bright * gain)}, ${Math.min(255, (196 - warmth * 84) * bright * gain)})`;
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  const fill = context.createLinearGradient(0, -length * 0.3, 0, length * 0.3);
  fill.addColorStop(0, tone(1.12));
  fill.addColorStop(0.48, tone(0.94));
  fill.addColorStop(0.52, tone(0.76));
  fill.addColorStop(1, tone(0.86));
  context.fillStyle = fill;
  context.beginPath();
  context.moveTo(0, 0);
  context.bezierCurveTo(length * 0.16, -length * 0.4, length * 0.6, -length * 0.34, length, 0);
  context.bezierCurveTo(length * 0.62, length * 0.3, length * 0.2, length * 0.42, 0, 0);
  context.fill();
  context.restore();
}

/** Twigs that spread from the middle of the print with leaves on both sides; the hidden ones come first and darkest. */
function drawBunch(context, random) {
  const middle = SIZE / 2;
  for (let layer = 0; layer < 3; layer++) {
    for (let twig = 0; twig < 6; twig++) {
      let heading = (twig + layer / 3 + random() * 0.6) * (Math.PI / 3);
      let [x, y] = [middle, middle];
      const steps = 8 + Math.floor(random() * 5);
      context.strokeStyle = '#4a3d2e';
      context.lineWidth = 3;
      for (let step = 0; step < steps; step++) {
        const [fromX, fromY] = [x, y];
        x += Math.cos(heading) * 19;
        y += Math.sin(heading) * 19;
        heading += (random() - 0.5) * 0.5;
        context.beginPath();
        context.moveTo(fromX, fromY);
        context.lineTo(x, y);
        context.stroke();
        const bright = 0.4 + layer * 0.17 + random() * 0.24;
        for (const side of [-1, 1]) if (random() < 0.86) drawLeaf(context, x, y, 24 + random() * 17, heading + side * (0.6 + random() * 0.7), bright, random());
      }
      drawLeaf(context, x, y, 34, heading, 0.75 + random() * 0.2, random());
    }
  }
}

/** Single leaves on the ground, close together in the middle and far apart at the rim. */
function drawLitter(context, random) {
  for (let i = 0; i < 520; i++) {
    const heading = random() * Math.PI * 2;
    const reach = SIZE * 0.48 * random() ** 0.9;
    drawLeaf(context, SIZE * 1.5 + Math.cos(heading) * reach, SIZE / 2 + Math.sin(heading) * reach, 7 + random() * 6, random() * 6.3, 0.45 + random() * 0.5, random());
  }
}

/** Gives clear pixels the average colour of a leaf, so that edges do not turn black in small mip levels. */
function fillClear({ data }) {
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 8) data.set([176, 158, 116], i);
  return data;
}

function createLeafTexture(anisotropy) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [SIZE * 2, SIZE];
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const random = createRandom(83);
  drawBunch(context, random);
  drawLitter(context, random);
  const texture = new THREE.DataTexture(new Uint8Array(fillClear(context.getImageData(0, 0, SIZE * 2, SIZE)).buffer), SIZE * 2, SIZE);
  Object.assign(texture, { colorSpace: THREE.SRGBColorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy, needsUpdate: true });
  return texture;
}

/** Leaves sway in the wind, and every tree keeps only some of its bunches, each at a size of its own. */
const leafMotion = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 aBunch;\nattribute float aBare;\nuniform float uTime;')
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec2 root = instanceMatrix[3].xz;
      float hangs = step(0.0001, aBunch.y);
      float own = fract(aBunch.w + dot(root, vec2(0.377, 0.591)));
      transformed = mix(transformed, aBunch.xyz + (transformed - aBunch.xyz) * step(aBare, own) * mix(0.72, 1.3, fract(own * 13.7)), hangs);
      float gust = uTime + dot(root, vec2(0.31, 0.17));
      transformed.xz += hangs * position.y * 0.012 * vec2(sin(gust * 1.9) + 0.5 * sin(gust * 4.3), cos(gust * 1.3));
      transformed += hangs * 0.035 * sin(vec3(gust * 9.0, gust * 7.0, gust * 8.0) + position.yzx * 3.0);`,
    );
};

/** Leaves turn colour one by one, keep the shape of their bunch in the light and glow when the sun stands behind them. */
const leafShader = (shader) => {
  leafMotion(shader);
  shader.vertexShader = shader.vertexShader.replace(
    '#include <color_vertex>',
    'vColor = mix(instanceColor, vec3(0.13, 0.16, 0.05) + instanceColor * 0.3, color.g * color.g * 0.85) * color.r * (0.8 + 0.4 * fract(color.g * 7.0));',
  );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      // Small mip levels blur the gaps shut or the leaves away; this keeps as much of the crown as there is up close.
      vec2 texels = vMapUv * vec2(${SIZE * 2}.0, ${SIZE}.0);
      diffuseColor.a *= 1.0 + max(0.0, 0.5 * log2(max(dot(dFdx(texels), dFdx(texels)), dot(dFdy(texels), dFdy(texels))))) * 0.22;`,
    )
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
    .replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        float against = max(0.0, dot(-normalize(vViewPosition), directionalLights[0].direction));
        reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * against * against * against * 0.16;
      #endif`,
    );
};

/** What draws the leaves and what draws their shadows. */
export function createLeafMaterials(uniforms, { anisotropy }) {
  const cut = { map: createLeafTexture(anisotropy), alphaTest: 0.42, side: THREE.DoubleSide };
  return {
    leaves: patchMaterial(new THREE.MeshLambertMaterial({ ...cut, vertexColors: true }), 'leaves', uniforms, leafShader),
    leafShadow: patchMaterial(new THREE.MeshDepthMaterial({ ...cut, depthPacking: THREE.RGBADepthPacking }), 'leaf-shadow', uniforms, leafMotion),
  };
}
