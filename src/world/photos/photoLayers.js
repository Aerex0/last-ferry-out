import { GROUPS } from '../../assets/groups.js';

const stacked = (names) => names.map((name, layer) => ({ name, layer, u: 0, v: 0 }));

/**
 * The texture arrays that the world's shaders read and the photo in each layer. `kind` is what the loader calls these
 * photos, `sample` is the one whose pixel size and format the array takes. Facades lie in the order of building styles.
 */
export const STACKS = {
  Road: { kind: 'surface', sample: 'asphalt', places: stacked(['asphalt', 'pavement', 'asphaltWorn', 'asphaltCracked']) },
  Surface: {
    kind: 'surface',
    sample: 'plaster',
    places: stacked([
      'concrete', 'concreteBroken', 'brick', 'plaster', 'stone', 'roofing', 'metal', 'panels', 'shutter', 'rubble',
      'concreteCracked', 'lining', 'corrugated', 'rust',
      'plasterPeeling', 'shutterRusted', 'rubbleBrick', 'earth', 'sand', 'planks',
      'container', 'mud', 'sandWet',
    ]),
  },
  Facade: { kind: 'facade', sample: 'stone', places: stacked(['curtain', 'stone', 'ribbon', 'brick', 'shopsA', 'shopsB', 'warehouse']) },
  /** The last two layers hold two photos each, side by side. */
  Decal: {
    kind: 'decal',
    sample: 'leaks',
    shared: true,
    places: [
      ...stacked(['leaks', 'damp', 'cracks', 'roadPatches', 'potholes', 'rubbleHeap', 'manhole']),
      { name: 'arrow', layer: 7, u: 0, v: 0 },
      { name: 'lineWhite', layer: 7, u: 0.5, v: 0 },
      { name: 'rubbleStrip', layer: 8, u: 0, v: 0 },
      { name: 'linesYellow', layer: 8, u: 0, v: 0.5 },
    ],
  },
};

export const depthOf = ({ places }) => 1 + Math.max(...places.map(({ layer }) => layer));

/** The first zone on the route whose group brings this entry of the asset manifest. */
export const zoneOf = (section, name) => Object.keys(GROUPS).find((zone) => GROUPS[zone][section]?.includes(name));
