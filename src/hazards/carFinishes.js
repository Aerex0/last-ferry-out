import * as THREE from 'three';
import { FIRST_PART } from './bodywork.js';
import { PARTS } from './carShader.js';

/** A spot of the finish that has no gaps and no dirt from the road, for painted parts that stand off the body. */
const SPOTLESS = [2.7, 0.74];

const finish = (part, { color, at, worn = 0, lift = 0, isTinted = false, glow = 0 }) =>
  ({ color, at, layer: FIRST_PART + part, skin: [worn, lift, isTinted ? 1 : 0, glow] });
const plain = (hex, roughness, metalness = 0) => finish(PARTS.plain, { color: new THREE.Color(hex).toArray(), at: [roughness, metalness] });

const CHARRED = plain(0x2b221d, 0.95);

const NEW = {
  trim: plain(0x1b1c1e, 0.62),
  blackGloss: plain(0x08080a, 0.12),
  rubber: plain(0x101011, 0.8),
  chrome: plain(0xd0d3d6, 0.13, 1),
  mirror: plain(0xa8b0b4, 0.05, 1),
  alloy: plain(0x9fa2a5, 0.3, 0.85),
  steel: plain(0x5e6163, 0.45, 0.6),
  cavity: plain(0x040404, 1),
  underbody: plain(0x1c1914, 0.9),
  pipe: plain(0x4a3a2d, 0.7, 0.35),
  reflector: plain(0x5e0906, 0.12),
  grille: finish(PARTS.grille, {}),
  plate: finish(PARTS.plate, {}),
};

/** What a fire leaves of everything that is not painted. */
const BURNT = { trim: CHARRED, blackGloss: CHARRED, rubber: plain(0x0c0a09, 1), chrome: CHARRED, mirror: CHARRED, alloy: plain(0x5a4638, 0.85), steel: plain(0x3a2a20, 0.9), underbody: CHARRED, pipe: CHARRED, reflector: CHARRED, grille: NEW.cavity, plate: CHARRED };

/** How a window is: whole, cracked, or gone; behind a burnt one little is left of the cabin. */
export const WINDOW = { whole: 0, cracked: 1, gone: 2, burnt: 3 };

/** One look on the right half of a car and maybe another one on the left. */
const both = (look, [right, left = right]) => ({ ...look(right), other: look(left) });

/**
 * Everything a car is covered with. `worn` is 0 for new paint, up to 1 for scraped, and 2 for burnt; `glow` is the light
 * of its lamps, and `broken` tells which lamps give none, on the right and on the left.
 */
export function finishesOf({ worn = 0, lift = 0, glow = 0, broken = [false] }) {
  const isBurnt = worn > 1;
  const painted = { worn, isTinted: !isBurnt };
  const lamp = (part) => both((isBroken) => (isBurnt ? NEW.cavity : finish(part, { worn: isBroken ? 1 : 0, glow: isBroken ? 0 : glow })), broken);
  return {
    ...NEW,
    ...(isBurnt ? BURNT : {}),
    side: finish(PARTS.panel, painted),
    deck: finish(PARTS.deck, painted),
    fitting: finish(PARTS.panel, { ...painted, at: SPOTLESS }),
    headlamp: lamp(PARTS.headlamp),
    tailLamp: isBurnt ? NEW.cavity : finish(PARTS.tailLamp, { glow }),
    window: (states) => both((state) => finish(PARTS.glass, { worn: state, lift }), [states].flat()),
  };
}
