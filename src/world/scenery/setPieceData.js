/**
 * Reusable little scenes. Each part is [kind, metres along, metres outward, options]:
 * y, yaw, pitch, roll in radians, size, hex. Outward grows away from the road on either side.
 */
export const PIECES = {
  abandonedCar: [['sedanOpen', 0, 0.3, { yaw: 0.35, hex: '#6e7f8a' }], ['produce', 3.4, 0.6, { size: 0.6 }]],
  pileUp: [
    ['sedan', 0, 0.7, { yaw: 0.9, hex: '#7c2a22' }], ['sedanOpen', 4.6, 1.1, { yaw: -0.5, hex: '#c5c4bc' }],
    ['van', 9.4, 1.6, { yaw: 0.25, roll: 1.45, y: 0.95, hex: '#8d9aa0' }], ['rubble', 2.6, -0.4, { size: 0.5, hex: '#5a5650' }],
  ],
  overturnedBus: [['bus', 0, 2.6, { yaw: 0.22, roll: 1.5, y: 1.25, hex: '#b9702a' }], ['sedan', -8.6, 0.9, { yaw: 0.5, hex: '#39424a' }], ['barrier', 8.2, 0.2, { yaw: 0.6 }]],
  market: [
    ['stall', 0, 1.6, {}], ['stall', 5.2, 1.2, { roll: 1.25, y: 0.8, yaw: 0.4 }], ['stall', 10, 1.8, { yaw: 0.15 }],
    ['produce', 2.6, 0.5, {}], ['produce', 7.4, 0.9, { yaw: 2 }], ['produce', 11.4, 0.4, { yaw: 4, size: 0.8 }],
  ],
  roadblock: [['barrier', 0, 0.2, { yaw: 0.5 }], ['barrier', 5.6, 0.5, { yaw: -0.3 }], ['tape', 2.8, 0.35, { yaw: 1.5 }], ['tape', 8.6, 0.8, { yaw: 1.4 }], ['sedan', 11.5, 1.4, { yaw: -0.4, hex: '#d8d6cf' }]],
  busStop: [['shelter', 0, 1.7, { roll: -0.12 }], ['produce', -2.4, 0.6, { size: 0.5 }], ['sedanOpen', 7.6, 0.6, { yaw: -0.25, hex: '#4a5a42' }]],
  crashedHelicopter: [
    ['helicopter', 0, 3.6, { yaw: 0.8, roll: 0.42, pitch: 0.16, y: 0.1 }], ['boulder', -2.8, 2.6, { size: 0.9, hex: '#5a5650' }], ['boulder', 3.4, 4.8, { size: 1.2, hex: '#5a5650' }],
    ['barrier', -7, 0.3, { yaw: 0.4 }], ['tape', -4.2, 0.6, { yaw: 1.3 }], ['plate', 1.2, 1.6, { size: 1.6, pitch: 0.4, hex: '#4a4a4a' }],
  ],
  heavedPavement: [['plate', 0, 1, { size: 1.7, roll: 0.34, hex: '#77736b' }], ['plate', 2.8, 1.4, { size: 1.5, roll: -0.28, pitch: 0.2, hex: '#6c6861' }], ['plate', -2.7, 1.2, { size: 1.3, roll: 0.5, yaw: 1, hex: '#4c4d4f' }], ['boulder', 1.6, 2.9, { size: 0.6, hex: '#66625a' }]],
  scaffolding: [['scaffold', 0, 3.4, {}], ['plate', -5.8, 1.8, { size: 0.9, roll: 0.5, hex: '#7a6040' }], ['barrier', 6.6, 0.4, { yaw: 0.2 }]],
  tunnelCordon: [['barrier', 0, 0, { yaw: 0.2 }], ['barrier', 6, 0.1, { yaw: -0.15 }], ['tape', 3, 0.05, { yaw: 1.57 }], ['tape', 9.2, 0.1, { yaw: 1.6 }]],
  halfBuriedPlayground: [['playground', 0, 6.6, { y: -1.05, roll: 0.12, pitch: -0.08 }], ['plate', -5, 3, { size: 1.1, roll: 0.3, hex: '#b0906a' }]],
  lifeguard: [['beachHut', 0, 6, { roll: -0.14, y: -0.2 }], ['boat', 9, 7.4, { yaw: 1.1, roll: 0.45, y: -0.3, hex: '#d5cdb8' }]],
  sandedCars: [['sedan', 0, 1.6, { yaw: 0.6, y: -0.42, roll: 0.1, hex: '#a58a5c' }], ['sedanOpen', 6.4, 2.8, { yaw: -1, y: -0.25, hex: '#8a4a34' }]],
  fallenContainers: [
    ['container', 0, 2, { yaw: 0.3, hex: '#8a3a22' }], ['container', 7.6, 2.6, { yaw: -0.5, roll: 0.5, y: 0.5, hex: '#2f5a70' }],
    ['container', 2, 5.4, { yaw: 1.3, hex: '#5a6a3a' }], ['container', 1.4, 3.6, { y: 2.6, yaw: 0.9, roll: 0.16, hex: '#a8791f' }],
  ],
  strandedBoat: [['boat', 0, 3.2, { yaw: 0.7, roll: 0.55, y: -0.1, hex: '#c9c4b4' }], ['tape', -4.4, 0.7, { yaw: 1.2 }], ['barrier', -7.4, 0.4, { yaw: 0.3 }]],
};

/** Where each scene plays: [metres into the leg, piece, side (-1 left, 1 right)]. */
export const PLACEMENTS = {
  downtown: [
    [34, 'roadblock', 1], [58, 'market', -1], [104, 'abandonedCar', 1], [132, 'busStop', -1], [176, 'pileUp', 1], [214, 'heavedPavement', -1], [262, 'scaffolding', 1],
    [300, 'abandonedCar', -1], [344, 'market', 1], [388, 'overturnedBus', -1], [436, 'heavedPavement', 1], [470, 'roadblock', -1], [522, 'pileUp', -1], [566, 'busStop', 1],
    [628, 'crashedHelicopter', -1], [668, 'heavedPavement', 1], [720, 'scaffolding', -1], [764, 'abandonedCar', 1], [812, 'market', -1], [858, 'overturnedBus', 1],
    [914, 'heavedPavement', -1], [952, 'roadblock', 1], [1004, 'pileUp', -1], [1048, 'busStop', 1], [1096, 'market', 1], [1142, 'scaffolding', -1], [1188, 'pileUp', 1],
    [1236, 'heavedPavement', -1], [1282, 'abandonedCar', 1], [1326, 'overturnedBus', -1], [1380, 'busStop', 1], [1426, 'market', -1], [1474, 'heavedPavement', 1],
    [1518, 'roadblock', -1], [1562, 'pileUp', 1], [1612, 'roadblock', 1], [1640, 'abandonedCar', -1],
  ],
  tunnel: [],
  boulevard: [
    [60, 'sandedCars', -1], [128, 'lifeguard', -1], [150, 'abandonedCar', 1], [232, 'heavedPavement', 1], [290, 'sandedCars', 1], [372, 'crashedHelicopter', -1], [440, 'pileUp', 1],
    [520, 'lifeguard', -1], [566, 'market', 1], [640, 'overturnedBus', 1], [730, 'sandedCars', -1], [800, 'halfBuriedPlayground', -1], [868, 'busStop', 1], [930, 'heavedPavement', -1],
    [1010, 'pileUp', -1], [1080, 'market', 1], [1160, 'lifeguard', -1], [1230, 'sandedCars', 1], [1320, 'halfBuriedPlayground', -1], [1400, 'overturnedBus', -1], [1470, 'abandonedCar', 1],
    [1560, 'strandedBoat', -1], [1640, 'heavedPavement', 1], [1700, 'roadblock', 1], [1790, 'strandedBoat', -1], [1850, 'pileUp', 1],
  ],
  harbor: [
    [40, 'roadblock', 1], [86, 'strandedBoat', -1], [130, 'fallenContainers', -1], [170, 'pileUp', 1], [236, 'halfBuriedPlayground', -1], [280, 'scaffolding', 1], [340, 'fallenContainers', -1],
    [402, 'busStop', 1], [450, 'strandedBoat', -1], [520, 'heavedPavement', 1], [566, 'fallenContainers', -1], [640, 'overturnedBus', 1], [700, 'roadblock', -1], [760, 'fallenContainers', 1],
    [900, 'roadblock', 1], [960, 'strandedBoat', -1], [1030, 'pileUp', 1], [1090, 'halfBuriedPlayground', -1], [1150, 'scaffolding', 1], [1220, 'fallenContainers', -1], [1290, 'market', 1],
    [1370, 'strandedBoat', -1], [1430, 'abandonedCar', 1], [1500, 'fallenContainers', -1], [1560, 'heavedPavement', 1], [1630, 'roadblock', -1],
  ],
};

const TUNNEL_CORDONS = [286, 330, 594, 660, 704, 946, 1100];
PLACEMENTS.tunnel = TUNNEL_CORDONS.map((at, i) => [at, 'tunnelCordon', i % 2 ? 1 : -1]);

/** Distance from the centre line to a piece's own origin. */
export const PIECE_LINE = { downtown: 9.4, boulevard: 9.6, harbor: 9.4, tunnel: 8.5 };
