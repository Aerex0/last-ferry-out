import * as THREE from 'three';
import { SKIES } from '../../assets/manifest.js';
import { zoneOf } from './photoLayers.js';

const FADE_SECONDS = 1.5;
/** Photos of a closed cloud cover keep their place, since no sun has to be brought in line. */
const OVERCAST = new Set(['downtown']);

/** Looks up a sky photo: the photo's sun is turned to azimuth `sun.x` and moved up by `sun.y` radians, both of the game's sun. */
export const SKY_PHOTO_PARS = `
vec3 skyPhoto(sampler2D photo, vec3 ray, vec2 sun) {
  float level = cos(asin(ray.y));
  float elevation = asin(ray.y) - sun.y * level * level;
  return textureLod(photo, vec2((atan(ray.z, ray.x) - sun.x) / 6.283185 + 0.5, elevation / 3.141593 + 0.5), 0.0).rgb;
}`;

const flatPhoto = () => {
  const texture = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  texture.needsUpdate = true;
  return texture;
};

/**
 * The sky photos by name: { background, lighting, share, liftTo }. `share` rises to 1 after a photo has arrived;
 * `liftTo` tells how far a photo must rise for its sun to stand at the given elevation.
 */
export function createSkyPhotos({ assets, arrivals }) {
  const blank = flatPhoto();
  const photos = {};
  for (const [name, { sunDirection }] of Object.entries(SKIES)) {
    const liftTo = (elevation) => (OVERCAST.has(name) ? 0 : elevation - Math.asin(sunDirection[1]));
    const photo = { background: blank, lighting: blank, share: 0, liftTo, hasArrived: false };
    photos[name] = photo;
    arrivals.when(zoneOf('skies', name), () => {
      const { background, lighting } = assets.sky(name);
      Object.assign(photo, { background, lighting, hasArrived: true });
    });
    if (photo.hasArrived) photo.share = 1;
  }

  const fade = (dt) => {
    for (const photo of Object.values(photos)) if (photo.hasArrived) photo.share = Math.min(1, photo.share + dt / FADE_SECONDS);
  };

  return { photos, fade };
}
