import { DECALS, FACADES, MODELS, SKIES, SURFACES } from './catalogue.mjs';
import { requestJson } from './originals.mjs';
import { writeAsset } from './output.mjs';

/** Numbers of the asset pages on library.pbrpx.com. */
const PBRPX_PAGES = {
  PX_Asphalt_02: 320, PX_Bollard_01: 836, PX_Brick_Ruins_04: 732, PX_Brick_Ruins_08: 735, PX_Brick_Ruins_10: 743, PX_Brick_Ruins_13: 740,
  PX_Brick_Ruins_18: 731, PX_Brick_Ruins_20: 744, PX_Brick_Ruins_21: 745, PX_Broken_Wall_01: 1140, PX_Cement_Rubble_01: 717,
  PX_Cement_Rubble_02: 718, PX_Chamaedorea_elegans_Atlas_01: 35, PX_Concrete_fragments_02: 243, PX_Damaged_Traffic_Cone_01: 838,
  PX_Debris_Ground_03: 350, PX_Debris_Ground_11: 429, PX_Distribution_Box_01: 946, PX_Fire_Hydrant_01: 945,
  PX_Forward_Arrow_Road_Marking_01: 977, PX_Junked_Tire_01: 1045, PX_Manhole_Cover_06: 844, PX_Road_Marking_Line_06: 991,
  PX_Traffic_Cone_01: 846, PX_White_Road_Line_01: 996,
};

const LIBRARIES = {
  async polyhaven(id) {
    const { name, authors } = (await requestJson('https://api.polyhaven.com/assets?type=all'))[id];
    return { name, author: Object.keys(authors).join(', '), page: `https://polyhaven.com/a/${id}`, licence: 'https://polyhaven.com/license' };
  },
  async ambientcg(id) {
    return { name: id, author: 'ambientCG', page: `https://ambientcg.com/view?id=${id}`, licence: 'https://docs.ambientcg.com/license/' };
  },
  async pbrpx(id) {
    if (!PBRPX_PAGES[id]) throw new Error(`The page of ${id} is missing in PBRPX_PAGES`);
    return { name: id, author: 'PBRPX', page: `https://library.pbrpx.com/asset?asset=${PBRPX_PAGES[id]}`, licence: 'https://pbrpx.com/' };
  },
};

const INTRODUCTION = `# Credits

Every texture, sky and model in this folder is made from works that their authors released under CC0 1.0
(https://creativecommons.org/publicdomain/zero/1.0/): free for any use, no attribution required. Thank you anyway!
\`scripts/build-assets.sh\` downloads the originals, resizes, recolours, simplifies and compresses them, and writes this list.

| Work | Author | Licence | Used in |
| --- | --- | --- | --- |
`;

function listUses() {
  const uses = new Map();
  for (const [section, recipes] of Object.entries({ surfaces: SURFACES, decals: DECALS, facades: FACADES, skies: SKIES, models: MODELS })) {
    for (const [name, { from }] of Object.entries(recipes)) {
      for (const source of [from].flat()) uses.set(source, [...(uses.get(source) ?? []), `${section}/${name}`]);
    }
  }
  return [...uses].sort(([a], [b]) => (a < b ? -1 : 1));
}

export async function writeCredits() {
  const rows = await Promise.all(listUses().map(async ([source, uses]) => {
    const [library, ...path] = source.split('/');
    const { name, author, page, licence } = await LIBRARIES[library](path.at(-1));
    return `| [${name}](${page}) | ${author} | [CC0 1.0](${licence}) | ${uses.join(', ')} |\n`;
  }));
  await writeAsset('CREDITS.md', Buffer.from(INTRODUCTION + rows.join('')));
}
