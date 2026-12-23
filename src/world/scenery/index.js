import { boulevardKinds, buildBoulevard } from './boulevard.js';
import { buildDowntown, downtownKinds } from './downtown.js';
import { buildHarbor, harborKinds } from './harbor.js';
import { kitKinds } from './kit.js';
import { setPieceKinds } from './setPieces.js';
import { buildTunnel, tunnelKinds } from './tunnel.js';

/** Keyed by ZONES[zone].scenery. */
export const SCENERY = {
  downtown: { kinds: downtownKinds, build: buildDowntown },
  tunnel: { kinds: tunnelKinds, build: buildTunnel },
  boulevard: { kinds: boulevardKinds, build: buildBoulevard },
  harbor: { kinds: harborKinds, build: buildHarbor },
};

export const allKinds = (assets) =>
  Object.assign(kitKinds(assets), setPieceKinds(assets), ...Object.values(SCENERY).map((scenery) => scenery.kinds(assets)));
