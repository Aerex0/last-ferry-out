/**
 * What a strong GPU gets on top of the shared quality settings. `textureScale`, `anisotropy` and `fireLights` are read once
 * at start-up; the rest follows the settings while driving.
 */
const FULL = { sharp: 1, textureScale: 2, anisotropy: 16, shadowScale: 2, softShadows: true, reflectionScale: 2, reliefAhead: 270, fireLights: 3 };
const BASIC = { sharp: 0, textureScale: 1, anisotropy: 4, shadowScale: 1, softShadows: false, reflectionScale: 1, reliefAhead: 100, fireLights: 1 };

export const detailFor = ({ sceneryDensity }) => (sceneryDensity >= 1 ? FULL : BASIC);
