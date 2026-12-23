import { boulevardKinds, buildBoulevard } from './boulevard.js';
import { buildDowntown, downtownKinds } from './downtown.js';
import { kitKinds } from './kit.js';
import { buildTunnel, tunnelKinds } from './tunnel.js';

/** Keyed by ZONES[zone].scenery. */
export const SCENERY = {
  downtown: { kinds: downtownKinds, build: buildDowntown },
  tunnel: { kinds: tunnelKinds, build: buildTunnel },
  boulevard: { kinds: boulevardKinds, build: buildBoulevard },
};

export const allKinds = (assets) =>
  Object.assign(kitKinds(assets), ...Object.values(SCENERY).map((scenery) => scenery.kinds(assets)));
