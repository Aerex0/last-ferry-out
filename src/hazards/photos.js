import { MODELS, SURFACES } from '../assets/manifest.js';

/** What obstacles are covered with; the place in this list is the layer in the texture arrays. */
export const PHOTOS = [
  SURFACES.concrete, SURFACES.metal, SURFACES.rust, SURFACES.planks,
  MODELS.rubbleSmall, MODELS.barrierJersey, MODELS.cone, MODELS.coneBroken, MODELS.coveredCar, MODELS.tyre, MODELS.wheelRim,
  MODELS.boulderA, MODELS.boulderB, MODELS.cardboardBox,
];

export const layerOf = ({ map }) => PHOTOS.findIndex((photo) => photo.map.url === map.url);
