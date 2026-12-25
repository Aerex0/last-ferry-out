/** The tint that takes the orange out of the photographed sand, as the road shader does. */
export const SAND_HEX = '#ddedff';
/** The tint for palms, whose trunks turn yellow in the light of the boulevard. */
export const PALM_HEX = '#d4e0df';
/** Sand that has blown against something: a dune `size` metres in radius. */
const drift = (along, x, size, tall, yaw = 0) => ['dune', along, 0, { x, size, tall, yaw, y: -0.1, hex: SAND_HEX, power: 1 }];

/**
 * Reusable little scenes. Each part is [kind, metres along, metres outward, options]:
 * y, yaw, pitch, roll in radians, size, tall to stretch it upwards, hex, power for its lights, and x to stand that far from the middle of the road.
 * Outward grows away from the road on either side.
 */
export const PIECES = {
  abandonedCar: [['car', 0, 0.5, { yaw: 0.35, hex: '#6e7f8a', power: 1 }], ['luggage', 3.8, 0.8, { yaw: 1 }]],
  burntOut: [['burntCar', 0, 0.6, { yaw: -0.4, y: -0.1 }], ['chunks', 3.4, 0.3, { size: 0.8 }]],
  parkedCar: [['coveredCar', 0, 0.2, { yaw: 0.12 }], ['bags', 3.6, 1.2, {}]],
  pileUp: [
    ['wreckedCar', 0, 0.9, { yaw: 0.9, hex: '#8c2f25' }], ['car', 4.7, 1.1, { yaw: -0.5, hex: '#c5c4bc' }],
    ['wreckedCar', 9.6, 1.9, { yaw: 0.25, roll: 3.08, y: 1.15, hex: '#5d7480' }], ['chunks', 2.6, -0.2, { size: 0.7 }],
  ],
  overturnedBus: [['bus', 0, 2.6, { yaw: 0.22, roll: 1.5, y: 1.25, hex: '#b9702a' }], ['coveredCar', -8.6, 0.6, { yaw: 0.5 }], ['barrier', 8.2, 0.2, { yaw: 0.6 }]],
  dumpedBins: [['bins', 0, 2.2, { yaw: 0.4 }], ['bags', 1.9, 2.6, { yaw: 1 }], ['cartons', 3.4, 2, { yaw: 2 }], ['bench', -4, 1.4, {}], ['bags', 5.2, 2.7, { yaw: 4, size: 1.1 }]],
  market: [
    ['stallRed', 0, 1.6, {}], ['fruit', 1.9, 0.4, { yaw: 1 }], ['table', 3.4, 1.4, { yaw: 0.2 }], ['stallBlue', 6.4, 1.7, { yaw: 0.12 }], ['crates', 8.6, 0.7, {}],
    ['stallRed', 10.8, 1.5, { yaw: 0.5, roll: 1.2, y: 0.9 }], ['tableFallen', 8.8, 2.4, { yaw: 1 }], ['fruit', 12.8, 0.3, { yaw: 3 }], ['cartons', -2.2, 1.2, { yaw: 2 }],
  ],
  roadblock: [['barrier', 0, 0.2, { yaw: 0.5 }], ['barrier', 5.6, 0.5, { yaw: -0.3 }], ['tape', 2.8, 0.35, { yaw: 1.5 }], ['tape', 8.6, 0.8, { yaw: 1.4 }], ['coveredCar', 11.5, 1.2, { yaw: -0.4 }]],
  busStop: [['shelter', 0, 1.7, { roll: -0.12 }], ['luggage', -3, 1, {}], ['wreckedCar', 7.6, 0.6, { yaw: -0.25, hex: '#4a5a42' }]],
  crashedHelicopter: [
    ['helicopter', 0, 3.6, { yaw: 0.8, roll: 0.42, pitch: 0.16, y: 0.1 }], ['pile', -2.8, 2.6, { size: 0.6 }], ['pile', 3.4, 4.8, { size: 0.8 }],
    ['barrier', -7, 0.3, { yaw: 0.4 }], ['tape', -4.2, 0.6, { yaw: 1.3 }], ['slab', 1.2, 1.6, { size: 1.3, pitch: 0.4 }],
  ],
  heavedPavement: [['slab', 0, 1, { size: 1.5, roll: 0.34 }], ['slab', 2.8, 1.4, { size: 1.3, roll: -0.28, pitch: 0.2 }], ['slab', -2.7, 1.2, { size: 1.1, roll: 0.5, yaw: 1 }], ['pile', 1.6, 2.9, { size: 0.55 }]],
  scaffolding: [['scaffold', 0, 3.4, {}], ['cartons', -5.8, 1.8, {}], ['barrier', 6.6, 0.4, { yaw: 0.2 }]],
  tunnelCordon: [['barrier', 0, 0.1, { yaw: 0.1 }], ['barrier', 6, 0.15, { yaw: -0.1 }], ['tape', 3, 0.05, { yaw: 1.57 }], ['tape', 9.2, 0.1, { yaw: 1.6 }]],
  shelteredCars: [['car', 0, 2.2, { yaw: 0.05, hex: '#8d9aa2', power: 1 }], ['car', 7.6, 2.6, { yaw: -0.09, hex: '#7a2a22', power: 1 }], ['luggage', 11.4, 2.2, { yaw: 1 }], ['car', 15.2, 2.3, { yaw: 0.03, hex: '#b5b0a2' }]],
  buriedCar: [['wreckedCar', 0, 2.4, { yaw: 0.9, pitch: 0.12, roll: 0.62, y: 2.35, hex: '#7c3a2c' }]],
  carOverTheEdge: [['car', 0, 11.7, { yaw: 1.42, pitch: -0.3, y: 20.05, hex: '#c4c0b4', power: 1 }]],
  beachClub: [
    ['sunbeds', 0, 7.4, { yaw: 0.2 }], ['sunbeds', 4.6, 8, { yaw: -0.25 }], ['sunbeds', 9.4, 7.2, { yaw: 0.1 }], ['sunbeds', 2.6, 12.6, { yaw: -0.4 }], ['sunbeds', 7.4, 13, { yaw: 0.5 }],
    ['surfRack', 13.6, 6.4, { yaw: 1.3 }],
  ],
  derailedTram: [['tram', 0, 2.1, { yaw: 0.3, roll: -0.05, y: -0.06, power: 1 }], ['slab', -7.6, 0.6, { size: 1.2, roll: 0.3 }], ['chunks', -5.4, -0.3, { size: 0.8 }], ['luggage', 5.4, 0.2, { yaw: 1.1 }]],
  tunnelGantry: [['signBridge', 0, 0, { x: 0, y: -0.1 }], ['tunnelSign', 0, 0, { x: 0, y: -0.1 }]],
  ferryGantry: [['signBridge', 0, 0, { x: 0, y: -0.1 }], ['ferrySign', 0, 0, { x: 0, y: -0.1 }]],
  leftLuggage: [['luggage', 0, 0.8, {}], ['luggage', 2.6, 1.6, { yaw: 2.4 }], ['bench', 5, 1.6, {}], ['bags', -2.4, 1.4, { size: 0.9 }]],
  halfBuriedPlayground: [['playground', 0, 7.4, { y: -0.45, roll: 0.08, pitch: -0.05 }], ['slab', -5, 3, { roll: 0.3 }]],
  lifeguard: [['beachHut', 0, 7, { roll: -0.09, pitch: 0.04, y: -0.2 }], ['boat', 10.5, 8.4, { yaw: 1.1, roll: 0.42, y: -0.2, hex: '#d5cdb8' }]],
  sandedCars: [['wreckedCar', 0, 1.6, { yaw: 0.6, y: -0.42, roll: 0.1, hex: '#8d8a76' }], ['coveredCar', 6.4, 2.8, { yaw: -1, y: -0.25 }]],
  fallenContainers: [
    ['container', 0, 2, { yaw: 0.3, hex: '#8a3a22' }], ['container', 7.6, 2.6, { yaw: -0.5, roll: 0.5, y: 0.5, hex: '#2f5a70' }],
    ['container', 2, 5.4, { yaw: 1.3, hex: '#5a6a3a' }], ['container', 1.4, 3.6, { y: 2.6, yaw: 0.9, roll: 0.16, hex: '#a8791f' }],
  ],
  pier: [['pier', 3, 0, { x: 0, y: -0.1, power: 1 }]],
  yachtAshore: [['yacht', 0, 0, { x: 25, yaw: 0.22, y: -0.1 }], drift(1, 22, 5, 0.22, 1.4), drift(-3, 27, 6, 0.2, 1.3), ['luggage', -5, 0, { x: 12.6, yaw: 1 }], ['driftwood', 6, 0, { x: 19, yaw: 2 }], ['boat', -12, 0, { x: 24, yaw: 0.9, roll: 0.5, y: -0.25, size: 0.6, hex: '#e6dfcc' }]],
  wreck: [['wreck', 0, 0, { x: 78, yaw: 0.25, y: -0.9 }]],
  bathingHuts: [['cabinRow', 0, 0, { x: 21.5, yaw: -1.5, y: -0.1 }], drift(6, 20.6, 2.6, 0.45), drift(-8, 22.6, 3.4, 0.3), ['sunbeds', -9, 0, { x: 26.5, yaw: 0.3 }], ['surfRack', 16.5, 0, { x: 18.5, yaw: 1.2 }]],
  beachBar: [['beachBar', 0, 0, { x: 22, yaw: -1.1, y: -0.1, power: 1 }], drift(6.5, 21, 3.2, 0.3), ['sunbeds', 11, 0, { x: 24, yaw: 0.4 }], ['sunbeds', -11, 0, { x: 26, yaw: -0.3 }], ['bins', -6, 0, { x: 18, yaw: 1 }]],
  fishingBoats: [
    ['boat', 0, 0, { x: 19.5, yaw: 0.35, roll: 0.3, y: -0.25, hex: '#3f7f8c' }], ['netRack', 9.5, 0, { x: 18.5, yaw: -0.5, y: -0.1 }], ['boat', 16, 0, { x: 23.5, yaw: 0.15, roll: -0.26, y: -0.2, hex: '#c9a13e' }], ['crates', 4.5, 0, { x: 16.2 }], ['crates', 5.8, 0, { x: 16.8, yaw: 1 }],
    ['netRack', -10.5, 0, { x: 22, yaw: 0.6, y: -0.1 }], ['driftwood', -5, 0, { x: 25, yaw: 1 }],
  ],
  strandedBuoy: [['buoy', 0, 0, { x: 21, roll: 0.42, yaw: 0.6, y: -0.7 }], drift(2, 20, 4, 0.28), ['tape', -5, 0, { x: 16.5, yaw: 1.2 }], ['driftwood', 5.5, 0, { x: 24, yaw: 1.6 }]],
  breakwater: Array.from({ length: 24 }, (_, i) => ['tetrapod', i * 2.1 - 25 + (i % 2) * 0.5, 0, { x: 27.5 + ((i * 7) % 5) * 0.9, y: (i % 3 ? -0.9 : 0.1) + (i % 4) * 0.12, yaw: i * 1.3, pitch: ((i * 5) % 7) * 0.12 - 0.3, size: 1.2 }]),
  containersAshore: [
    ['container', 0, 0, { x: 21, yaw: 0.5, roll: 0.22, y: -0.45, hex: '#8a3a22' }], ['container', 9, 0, { x: 26, yaw: -0.7, y: -0.6, pitch: 0.15, hex: '#2f5a70' }], ['container', -8, 0, { x: 28.5, yaw: 1.2, y: -0.9, roll: -0.3, hex: '#a8791f' }],
    ['crates', 4, 0, { x: 17.4, yaw: 1 }], ['cartons', 5.6, 0, { x: 18.2, yaw: 2 }], ['driftwood', -3, 0, { x: 18, yaw: 0.6 }],
  ],
  marketSquare: [
    ['fountain', 0, 0, { x: 25, y: -0.1 }], ['stallRed', -13, 0, { x: 14.6, yaw: 0.1 }], ['fruit', -10.6, 0, { x: 13.6, yaw: 1 }], ['stallBlue', -5.5, 0, { x: 14.3, yaw: -0.15 }], ['stallRed', 1.5, 0, { x: 15.4, yaw: 0.6, roll: 1.2, y: 0.9 }],
    ['crates', 4.6, 0, { x: 14.4, yaw: 1 }], ['tableFallen', -1.6, 0, { x: 16.6, yaw: 1 }], ['cartons', -16, 0, { x: 15.5, yaw: 2 }], ['bench', -7, 0, { x: 22, yaw: 0.8 }], ['bench', 7.5, 0, { x: 23.5, yaw: 2.2 }], ['bags', 9, 0, { x: 18.5, yaw: 1 }],
    ['palmTall', -14, 0, { x: 29, hex: PALM_HEX, roll: 0.06 }], ['palmTall', 3, 0, { x: 33, hex: PALM_HEX, roll: 0.04, yaw: 2 }], ['palmShort', -7, 0, { x: 34, hex: PALM_HEX, yaw: 4 }], drift(14, 22, 4.5, 0.22), drift(-4, 30, 5, 0.18),
  ],
  fishMarket: [
    ['stallBlue', -21, 0, { x: 14.4 }], ['crates', -17.6, 0, { x: 13.8, yaw: 0.4 }], ['stallBlue', -13.5, 0, { x: 14.7, yaw: 0.12 }], ['tableFallen', -10, 0, { x: 15.4, yaw: 2 }], ['stallRed', -5, 0, { x: 14.6, yaw: -0.1 }], ['crates', -1.6, 0, { x: 14, yaw: 2 }], ['crates', -0.4, 0, { x: 15, yaw: 1 }],
    ['netRack', -15, 0, { x: 24, yaw: 0.9, y: -0.1 }], ['boat', -3, 0, { x: 24, yaw: 1.15, roll: 0.24, y: -0.15, hex: '#3f7f8c' }], ['boat', 9, 0, { x: 28.5, yaw: 1.4, roll: -0.3, y: -0.2, hex: '#b9573a' }], ['netRack', 13, 0, { x: 20.5, yaw: 1.5, y: -0.1 }],
    ['coveredCar', 21, 0, { x: 21, yaw: 1.5 }], ['bins', 24.5, 0, { x: 18.8, yaw: 1.3 }], ['cartons', 24, 0, { x: 24.5, yaw: 1 }], drift(20, 30, 5, 0.24), drift(4, 20, 3.4, 0.2),
  ],
  sideStreet: [['coveredCar', 0, 0, { x: 21, yaw: 1.4 }], ['bins', 4, 0, { x: 18.6, yaw: 1.2 }], ['bags', 5.2, 0, { x: 20.5, yaw: 2 }], ['pile', -3, 0, { x: 27, size: 1.1, hex: '#cbb395' }], ['cartons', 4.6, 0, { x: 24, yaw: 1 }]],
  shopsNorth: [
    ['shopRow0', 0, 0, { x: 17.8, yaw: -1.571, y: -0.1, power: 1 }], ['surfRack', 24, 0, { x: 15.2, yaw: 1.5 }], ['crates', 19.5, 0, { x: 14.8, yaw: 0.4 }], ['cafeTable', -3, 0, { x: 14.6 }], ['cafeTable', 1, 0, { x: 14.9, yaw: 2 }], ['bins', -24, 0, { x: 14.9 }],
    drift(-14, 16.8, 3, 0.34), drift(14, 17, 3.6, 0.26), ['car', 9, 0, { x: 11.2, yaw: 0.06, hex: '#7f8f86' }],
  ],
  shopsSouth: [['shopRow1', 0, 0, { x: 17.8, yaw: -1.571, y: -0.1, power: 1 }], ['cafeTable', 17, 0, { x: 14.7 }], ['cafeTable', 13.5, 0, { x: 14.9, yaw: 1 }], ['surfRack', 3, 0, { x: 14.6, yaw: 1.4 }], ['coveredCar', -12, 0, { x: 11.4, yaw: -0.08 }], ['bench', -5, 0, { x: 12.6 }]],
  petrolStation: [
    ['petrolStation', 0, 0, { x: 22.5, yaw: -1.571, y: -0.1, power: 1 }], ['burntCar', 7, 0, { x: 17.6, yaw: 0.5, y: -0.15 }], ['car', -8.5, 0, { x: 19.6, yaw: 0.12, hex: '#a9b4b4', power: 1 }], ['wreckedCar', -17, 0, { x: 15.6, yaw: -0.8, hex: '#6d4a30' }],
    drift(10.5, 20, 4.5, 0.26), drift(-12, 16.5, 3, 0.24), ['bins', -6, 0, { x: 30.6, yaw: 1 }], ['luggage', -11.5, 0, { x: 21.5, yaw: 1 }], ['pile', 11.5, 0, { x: 17, size: 0.9, hex: '#cbbfa6' }], ['chunks', 13, 0, { x: 14.4, size: 0.8, hex: '#cbbfa6' }],
  ],
  grandHotel: [
    ['hotel', 0, 0, { x: 33, yaw: -0.87, y: -0.1, power: 1 }], ['fountain', -10, 0, { x: 21.5, y: -0.1 }],
    ['heap', -20, 0, { x: 43, size: 2.2, hex: '#d9b3a0' }], ['heap', -13, 0, { x: 45, size: 1.7, hex: '#d9b3a0', yaw: 2 }], ['moundA', -24, 0, { x: 38, size: 1.3, hex: '#dcb7a4', yaw: 1 }],
    drift(8, 20.5, 5, 0.2, 0.7), drift(-6, 31, 5.5, 0.2, 0.7), drift(-16, 38, 6, 0.24, 0.7),
    ['palmTall', -22, 0, { x: 24, hex: PALM_HEX, roll: 0.04 }], ['palmTall', -17, 0, { x: 15, hex: PALM_HEX, roll: 0.07, size: 0.95 }], ['palmTall', 2, 0, { x: 15.5, hex: PALM_HEX, roll: 0.05 }], ['palmShort', -30, 0, { x: 31, hex: PALM_HEX, yaw: 2 }],
    ['car', -3, 0, { x: 24.5, yaw: 0.6, hex: '#2c3a48' }], ['coveredCar', -29, 0, { x: 18.5, yaw: -0.7 }], ['luggage', 2.5, 0, { x: 23, yaw: 1 }], ['luggage', -1, 0, { x: 27.5, yaw: 2.6 }],
    ...[-58, -52, -46, -40, -22.5, -16.5, 6, 12].map((along) => ['balustrade', along, 0, { x: 14.6, y: -0.1 }]),
  ],
  strandedBoat: [['boat', 0, 3.2, { yaw: 0.7, roll: 0.55, y: -0.1, hex: '#c9c4b4' }], ['tape', -4.4, 0.7, { yaw: 1.2 }], ['barrier', -7.4, 0.4, { yaw: 0.3 }]],
};

/** Where each scene plays: [metres into the leg, piece, side (-1 left, 1 right)]. */
export const PLACEMENTS = {
  downtown: [
    [34, 'roadblock', 1], [58, 'dumpedBins', -1], [104, 'abandonedCar', 1], [132, 'busStop', -1], [176, 'pileUp', 1], [214, 'heavedPavement', -1], [250, 'derailedTram', -1], [262, 'scaffolding', 1],
    [300, 'burntOut', -1], [344, 'parkedCar', 1], [388, 'overturnedBus', -1], [436, 'heavedPavement', 1], [470, 'roadblock', -1], [522, 'pileUp', -1], [566, 'busStop', 1],
    [628, 'crashedHelicopter', -1], [590, 'tunnelGantry', 1], [668, 'heavedPavement', 1], [720, 'scaffolding', -1], [764, 'burntOut', 1], [812, 'dumpedBins', -1], [858, 'overturnedBus', 1],
    [914, 'heavedPavement', -1], [952, 'roadblock', 1], [1004, 'pileUp', -1], [1048, 'busStop', 1], [1096, 'leftLuggage', 1], [1142, 'scaffolding', -1], [1188, 'pileUp', 1],
    [1226, 'derailedTram', 1], [1340, 'tunnelGantry', 1],    [1236, 'heavedPavement', -1], [1282, 'abandonedCar', 1], [1326, 'overturnedBus', -1], [1380, 'busStop', 1], [1426, 'parkedCar', -1], [1474, 'heavedPavement', 1],
    [1518, 'roadblock', -1], [1562, 'pileUp', 1], [1612, 'roadblock', 1], [1640, 'burntOut', -1],
  ],
  tunnel: [],
  boulevard: [
    [76, 'bathingHuts', -1], [128, 'lifeguard', -1], [150, 'abandonedCar', 1], [196, 'beachBar', -1], [262, 'leftLuggage', -1], [270, 'petrolStation', 1],
    [306, 'heavedPavement', 1], [318, 'beachClub', -1], [372, 'crashedHelicopter', -1], [440, 'pileUp', 1], [470, 'bathingHuts', -1], [492, 'marketSquare', 1],
    [520, 'lifeguard', -1], [532, 'sideStreet', 1], [566, 'market', 1], [617, 'yachtAshore', -1], [640, 'sandedCars', 1], [700, 'beachClub', -1], [827, 'pier', -1],
    [868, 'busStop', 1], [892, 'beachClub', -1], [930, 'heavedPavement', -1], [990, 'fishingBoats', -1], [1010, 'abandonedCar', 1], [1060, 'fishingBoats', -1],
    [1088, 'fishMarket', 1], [1160, 'lifeguard', -1], [1210, 'sandedCars', 1], [1238, 'leftLuggage', -1], [1296, 'shopsNorth', 1],
    [1320, 'halfBuriedPlayground', -1], [1353, 'shopsSouth', 1], [1400, 'beachBar', -1], [1447, 'grandHotel', 1], [1482, 'beachClub', -1], [1526, 'ferryGantry', 1],
    [1560, 'strandedBoat', -1], [1575, 'breakwater', -1], [1622, 'breakwater', -1], [1640, 'heavedPavement', 1], [1665, 'strandedBuoy', -1], [1700, 'roadblock', 1],
    [1735, 'containersAshore', -1], [1790, 'strandedBoat', -1], [1815, 'wreck', -1], [1850, 'pileUp', 1],
  ],
  harbor: [
    [40, 'roadblock', 1], [86, 'strandedBoat', -1], [130, 'fallenContainers', -1], [170, 'pileUp', 1], [236, 'halfBuriedPlayground', -1], [280, 'scaffolding', 1], [340, 'fallenContainers', -1],
    [402, 'busStop', 1], [450, 'strandedBoat', -1], [520, 'heavedPavement', 1], [566, 'fallenContainers', -1], [640, 'overturnedBus', 1], [700, 'roadblock', -1], [760, 'fallenContainers', 1],
    [900, 'roadblock', 1], [960, 'strandedBoat', -1], [1030, 'pileUp', 1], [1090, 'halfBuriedPlayground', -1], [1150, 'scaffolding', 1], [1220, 'fallenContainers', -1], [1290, 'market', 1],
    [1430, 'abandonedCar', 1], [1516, 'leftLuggage', 1], [1590, 'parkedCar', 1],
  ],
};

const TUNNEL_CORDONS = [286, 330, 594, 660, 704, 946, 1100];
PLACEMENTS.tunnel = [...TUNNEL_CORDONS.map((at, i) => [at, 'tunnelCordon', i % 2 ? 1 : -1]), [455, 'shelteredCars', 1], [921, 'buriedCar', -1], [935, 'carOverTheEdge', 1]];

/** Distance from the centre line to a piece's own origin. */
export const PIECE_LINE = { downtown: 9.4, boulevard: 9.6, harbor: 9.4, tunnel: 8.5 };
