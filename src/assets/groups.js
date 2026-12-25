const STREET_DECALS = ['leaks', 'damp', 'cracks', 'roadPatches', 'potholes', 'rubbleHeap', 'rubbleStrip'];
const RUBBLE = [
  'chunkBricks', 'chunkPlaster', 'chunkWall', 'chunkStone', 'chunkBrick', 'chunkMortar', 'chunkConcrete',
  'slabWide', 'slabSmall', 'rubbleSmall', 'rubbleLarge',
];

/** What to fetch for each zone, in the order the player reaches them. What an earlier zone already brought is not fetched again. */
export const GROUPS = {
  downtown: {
    surfaces: ['asphalt', 'pavement', 'concrete', 'concreteBroken', 'brick', 'plaster', 'stone', 'roofing', 'metal', 'panels', 'shutter', 'rubble', 'rust', 'planks'],
    decals: [...STREET_DECALS, 'manhole', 'lineWhite', 'linesYellow', 'arrow'],
    facades: ['curtain', 'stone', 'ribbon', 'brick', 'shopsA', 'shopsB'],
    skies: ['downtown'],
    models: [
      ...RUBBLE, 'barrier', 'cone', 'coneBroken', 'bollard', 'hydrant', 'distributionBox', 'utilityBox', 'coveredCar', 'tyre',
      'cardboardBox', 'trashBag', 'trashCan', 'trashCanLid', 'airConditioner', 'bench', 'fireEscape',
      'barrierJersey', 'wheelRim', 'boulderA', 'boulderB',
    ],
  },
  tunnel: {
    surfaces: ['asphaltWorn', 'concrete', 'concreteCracked', 'concreteBroken', 'lining', 'corrugated', 'rust', 'rubble'],
    decals: [...STREET_DECALS, 'leaksFaint'],
    skies: ['tunnel'],
    models: [...RUBBLE, 'wallLamp', 'brokenWall', 'barrier', 'barrierJersey', 'coveredCar', 'tyreJunked', 'wheelRim', 'barrelRed', 'pipeStraight', 'pipeBend', 'pipeValve'],
  },
  boulevard: {
    surfaces: ['asphaltCracked', 'pavement', 'concrete', 'plaster', 'plasterPeeling', 'brick', 'stone', 'roofing', 'shutterRusted', 'rubbleBrick', 'earth', 'sand', 'planks', 'bark'],
    decals: STREET_DECALS,
    facades: ['curtain', 'stone', 'ribbon', 'brick', 'shopsA', 'shopsB'],
    skies: ['boulevard'],
    models: [
      ...RUBBLE, 'palmTall', 'palmShort', 'stallRed', 'stallBlue', 'table', 'tableSmall', 'crate', 'crateFruit', 'brickRuin',
      'boulderA', 'boulderB', 'coveredCar', 'streetLamp', 'bench', 'barrierJersey',
    ],
  },
  harbor: {
    surfaces: ['asphaltWorn', 'concrete', 'concreteCracked', 'container', 'metal', 'panels', 'corrugated', 'rust', 'mud', 'sandWet', 'planks', 'rubble'],
    decals: STREET_DECALS,
    facades: ['warehouse', 'ribbon'],
    skies: ['harbor'],
    models: [...RUBBLE, 'container', 'buoy', 'barrelRed', 'barrelBlue', 'crate', 'barrierJersey', 'bollard', 'tyre', 'boulderA', 'boulderB', 'pipeStraight', 'pipeBend'],
  },
};
