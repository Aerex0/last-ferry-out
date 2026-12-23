import { DECALS, FACADES, MODELS, SKIES, SURFACES } from './catalogue.mjs';
import { buildContainer } from './container.mjs';
import { writeCredits } from './credits.mjs';
import { buildFacade } from './facades.mjs';
import { stopEncoders } from './ktx2.mjs';
import { updateManifest } from './manifestFile.mjs';
import { buildModel } from './models.mjs';
import { buildPalm } from './palm.mjs';
import { buildRubble } from './rubble.mjs';
import { buildSky } from './skies.mjs';
import { buildStall } from './stall.mjs';
import { buildDecal, buildSurface } from './surfaces.mjs';

/** Models without a scan of their own, put together from textures. */
const SHAPES = { container: buildContainer, palm: buildPalm, stall: buildStall, chunk: buildRubble, slab: buildRubble, heap: buildRubble };

const GROUPS = {
  SURFACES: { recipes: SURFACES, build: buildSurface },
  DECALS: { recipes: DECALS, build: buildDecal },
  FACADES: { recipes: FACADES, build: buildFacade },
  SKIES: { recipes: SKIES, build: buildSky },
  MODELS: { recipes: MODELS, build: (name, recipe) => (SHAPES[recipe.shape] ?? buildModel)(name, recipe) },
};

const wanted = process.argv.slice(2);
const isWanted = (group, name) => wanted.length === 0 || wanted.includes(name) || wanted.includes(`${group.toLowerCase()}/${name}`);

async function buildGroup([group, { recipes, build }]) {
  const names = Object.keys(recipes).filter((name) => isWanted(group, name));
  const entries = await Promise.all(names.map(async (name) => {
    const entry = await build(name, recipes[name]);
    process.stdout.write(`${group.toLowerCase()}/${name}\n`);
    return [name, entry];
  }));
  return [group, Object.fromEntries(entries)];
}

try {
  const built = await Promise.all(Object.entries(GROUPS).map(buildGroup));
  await updateManifest(Object.fromEntries(built), GROUPS);
  await writeCredits();
} finally {
  await stopEncoders();
}
