/**
 * What the game ships and how each piece is made. Ids are the libraries' own: <library>/<asset>.
 *
 * metres: real width of one repeat. mean: average linear colour the texture is graded to, or only its brightness.
 * even: how strongly broad light and dark patches are removed, so that the repeat does not show.
 * precise: maps stored as UASTC, five times larger; for near-grey colours and smooth reliefs.
 */

/** Tinted by the game as texel / mean * tint. */
const NEUTRAL = [0.5, 0.5, 0.5];

export const SURFACES = {
  asphalt: { from: 'pbrpx/Textures/PX_Asphalt_02', pixels: 2048, metres: 2, mean: [0.062, 0.064, 0.068], saturation: 0.4, even: 0.9, precise: ['colour', 'normal'] },
  asphaltWorn: { from: 'polyhaven/asphalt_04', pixels: 2048, metres: 4.04, mean: [0.085, 0.085, 0.084], saturation: 0.5, even: 0.7, precise: ['normal'] },
  asphaltCracked: { from: 'polyhaven/asphalt_02', pixels: 2048, metres: 3, mean: [0.07, 0.071, 0.071], saturation: 0.5, even: 0.5, precise: ['normal'] },
  pavement: { from: 'polyhaven/concrete_tiles_02', pixels: 2048, metres: 1.83, mean: [0.19, 0.185, 0.175], saturation: 0.7, even: 0.8, precise: ['normal'] },
  concrete: { from: 'polyhaven/concrete_layers_02', metres: 2, mean: [0.31, 0.295, 0.27], saturation: 0.7, even: 0.7 },
  concreteCracked: { from: 'polyhaven/cracked_concrete', metres: 2, mean: [0.27, 0.26, 0.24], saturation: 0.7, even: 0.6 },
  concreteBroken: { from: 'polyhaven/rebar_reinforced_concrete', metres: 2, mean: [0.24, 0.23, 0.215], saturation: 0.08, even: 0.3 },
  brick: { from: 'polyhaven/medieval_red_brick', metres: 2, mean: [0.21, 0.1, 0.066], saturation: 0.85, even: 0.7 },
  plaster: { from: 'polyhaven/beige_wall_001', metres: 3, mean: NEUTRAL, saturation: 0.6, even: 0.6, precise: ['normal'] },
  plasterPeeling: { from: 'polyhaven/damaged_plaster', metres: 1.85, mean: [0.36, 0.33, 0.29], saturation: 0.8, even: 0.4 },
  stone: { from: 'polyhaven/sandstone_blocks_08', metres: 3, mean: [0.4, 0.36, 0.3], saturation: 0.7, even: 0.6 },
  roofing: { from: 'polyhaven/tarred_gravel', metres: 2.2, mean: [0.075, 0.074, 0.074], saturation: 0.6, even: 0.7 },
  lining: { from: 'polyhaven/long_white_tiles', metres: 1.27, mean: [0.3, 0.33, 0.31], saturation: 0.8, even: 0.5, precise: ['normal'] },
  metal: { from: 'polyhaven/blue_metal_plate', metres: 2.5, mean: NEUTRAL, saturation: 0.5, even: 0.9, precise: ['normal'] },
  container: { from: 'polyhaven/container_side', metres: 1.94, mean: NEUTRAL, saturation: 0.4, even: 0.6, precise: ['normal'] },
  panels: { from: 'polyhaven/box_profile_metal_sheet', metres: 2, mean: NEUTRAL, saturation: 0.4, even: 0.6, precise: ['normal'] },
  corrugated: { from: 'polyhaven/worn_corrugated_iron', metres: 1.8, mean: [0.3, 0.295, 0.285], saturation: 0.6, even: 0.7 },
  rust: { from: 'polyhaven/rusty_metal_05', metres: 1.25, mean: [0.17, 0.07, 0.03], saturation: 0.8, even: 0.8 },
  shutter: { from: 'polyhaven/painted_metal_shutter', metres: 2, mean: NEUTRAL, saturation: 0.5, even: 0.8 },
  shutterRusted: { from: 'polyhaven/rusted_shutter', metres: 1.8, mean: 0.08, saturation: 0.1, even: 0.6 },
  rubble: { from: 'pbrpx/Textures/PX_Debris_Ground_03', metres: 2, mean: [0.27, 0.25, 0.225], saturation: 0.6, even: 0.7 },
  rubbleBrick: { from: 'pbrpx/Textures/PX_Debris_Ground_11', metres: 2, mean: [0.24, 0.19, 0.16], saturation: 0.75, even: 0.7 },
  earth: { from: 'polyhaven/concrete_debris', metres: 2, mean: [0.1, 0.092, 0.081], saturation: 0.7, even: 0.6 },
  mud: { from: 'polyhaven/brown_mud_03', metres: 1.3, mean: [0.065, 0.052, 0.04], saturation: 0.8, even: 0.6 },
  sand: { from: 'polyhaven/dense_sand', metres: 1.8, mean: [0.47, 0.31, 0.17], saturation: 0.8, even: 0.8 },
  sandWet: { from: 'polyhaven/damp_beach_sand_02', metres: 1.87, mean: [0.17, 0.12, 0.075], saturation: 0.8, even: 0.8 },
  planks: { from: 'polyhaven/weathered_planks', metres: 2, mean: [0.21, 0.17, 0.13], saturation: 0.8, even: 0.4 },
  bark: { from: 'polyhaven/palm_tree_bark', metres: 1.3, mean: [0.2, 0.155, 0.115], saturation: 0.9, even: 0.4 },
};

/** below: the outline is everything under this height in the height map, which picks out the cracks. */
export const DECALS = {
  leaks: { from: 'ambientcg/Leaking001', metres: 2.5, saturation: 0.6 },
  leaksFaint: { from: 'ambientcg/Leaking002', metres: 2.5, saturation: 0.6 },
  damp: { from: 'ambientcg/Leaking008', metres: 2.5, saturation: 0.6 },
  cracks: { from: 'polyhaven/cracked_concrete', metres: 2, below: 0.465, mean: 0.045, saturation: 0.6 },
  roadPatches: { from: 'ambientcg/AsphaltDamageSet001', metres: 2.5, mean: 0.12, saturation: 0.4 },
  potholes: { from: 'ambientcg/AsphaltDamageSet002', metres: 2, mean: 0.09, saturation: 0.6 },
  rubbleHeap: { from: 'pbrpx/Textures/PX_Cement_Rubble_01', metres: 2, mean: 0.24, saturation: 0.55 },
  rubbleStrip: { from: 'pbrpx/Textures/PX_Cement_Rubble_02', pixels: [1024, 512], metres: [2, 1], mean: 0.24, saturation: 0.55 },
  manhole: { from: 'pbrpx/Textures/PX_Manhole_Cover_06', metres: 0.8, mean: 0.18, saturation: 0.6 },
  lineWhite: { from: 'pbrpx/Textures/PX_White_Road_Line_01', pixels: [256, 1024], metres: [0.25, 2], mean: 0.5, saturation: 0.6 },
  linesYellow: { from: 'pbrpx/Textures/PX_Road_Marking_Line_06', pixels: [1024, 256], metres: [2, 0.5], mean: 0.33, saturation: 0.9 },
  arrow: { from: 'pbrpx/Textures/PX_Forward_Arrow_Road_Marking_01', pixels: [512, 1024], metres: [1.5, 6], mean: 0.5, saturation: 0.6 },
};

/**
 * Textures stored at half the size they are made at, because the game never comes close enough to show more: walls, the
 * ground beside the road and small props. By path, without the name of the map.
 */
export const HALVED = [
  ...[
    'concreteCracked', 'concreteBroken', 'brick', 'plaster', 'plasterPeeling', 'stone', 'roofing', 'lining', 'container', 'panels',
    'corrugated', 'shutter', 'shutterRusted', 'rubble', 'rubbleBrick', 'earth', 'mud', 'sand', 'sandWet', 'bark',
  ].map((name) => `surfaces/${name}`),
  ...[
    'rubble', 'palm', 'brokenWall', 'bollard', 'hydrant', 'tyreJunked', 'barrelRed', 'barrelBlue', 'crate', 'crateFruit', 'trashBag',
    'trashCan', 'airConditioner', 'streetLamp', 'wallLamp', 'bench', 'tableSmall', 'pipes', 'pipesSmall',
  ].map((name) => `models/${name}`),
];

/** Sixteen bays each, 3.2 m wide and 3.5 m high, baked from modular kits by facades.mjs. */
const FACADE_SOURCES = ['polyhaven/modular_urban_apartments_facade', 'polyhaven/modular_factory_facade', 'ambientcg/Leaking001'];
export const FACADES = Object.fromEntries(
  ['curtain', 'stone', 'ribbon', 'brick', 'shopsA', 'shopsB', 'warehouse'].map((name) => [name, { from: FACADE_SOURCES }]),
);

/** Panoramas are turned so that the sun stands towards -Z, and scaled to an average brightness of one. */
export const SKIES = {
  downtown: { from: 'polyhaven/overcast_soil_puresky' },
  tunnel: { from: 'polyhaven/concrete_tunnel_02' },
  boulevard: { from: 'polyhaven/kloofendal_28d_misty_puresky', tint: [1.3, 0.96, 0.62] },
  harbor: { from: 'polyhaven/belfast_sunset_puresky', tint: [1.2, 0.95, 0.75], saturation: 1.3 },
};

/** Height of a storey in the game: the fire escape repeats at this distance. */
const FLOOR = 3.5;
const RUBBLE = {
  bricks: 'pbrpx/3D_Models/PX_Brick_Ruins_04',
  plaster: 'pbrpx/3D_Models/PX_Brick_Ruins_08',
  wall: 'pbrpx/3D_Models/PX_Brick_Ruins_10',
  stone: 'pbrpx/3D_Models/PX_Brick_Ruins_13',
  brick: 'pbrpx/3D_Models/PX_Brick_Ruins_18',
  mortar: 'pbrpx/3D_Models/PX_Brick_Ruins_20',
  concrete: 'pbrpx/3D_Models/PX_Concrete_fragments_02',
};
const STALL = ['polyhaven/rough_linen', 'polyhaven/weathered_planks', 'ambientcg/Leaking001'];
const PALM = ['pbrpx/Textures/PX_Chamaedorea_elegans_Atlas_01', 'polyhaven/palm_tree_bark'];

/**
 * triangles: about how many each level of detail may have.
 * parts: which parts of a kit to take, offsets: metres to move them, without: materials to leave out.
 * pivot: the centre of the base; 'middle' for loose pieces that tumble, 'back' for things that hang on a wall behind them.
 */
export const MODELS = {
  brokenWall: { from: 'pbrpx/3D_Models/PX_Broken_Wall_01', triangles: [5000, 1500, 300] },
  brickRuin: { from: 'pbrpx/3D_Models/PX_Brick_Ruins_21', triangles: [6000, 1800, 350] },
  chunkBricks: { shape: 'chunk', from: RUBBLE.bricks, triangles: [900, 300, 60], pivot: 'middle' },
  chunkPlaster: { shape: 'chunk', from: RUBBLE.plaster, triangles: [900, 300, 60], pivot: 'middle' },
  chunkWall: { shape: 'chunk', from: RUBBLE.wall, triangles: [900, 300, 60], pivot: 'middle' },
  chunkStone: { shape: 'chunk', from: RUBBLE.stone, triangles: [900, 300, 60], pivot: 'middle' },
  chunkBrick: { shape: 'chunk', from: RUBBLE.brick, triangles: [900, 300, 60], pivot: 'middle' },
  chunkMortar: { shape: 'chunk', from: RUBBLE.mortar, triangles: [900, 300, 60], pivot: 'middle' },
  chunkConcrete: { shape: 'chunk', from: RUBBLE.concrete, triangles: [900, 300, 60], pivot: 'middle' },
  slabWide: { shape: 'slab', from: Object.values(RUBBLE), size: [1.9, 0.18, 0.95], seed: 4, pivot: 'middle' },
  slabSmall: { shape: 'slab', from: Object.values(RUBBLE), size: [1.1, 0.15, 0.85], seed: 21, pivot: 'middle' },
  rubbleSmall: { shape: 'heap', from: Object.values(RUBBLE), size: [2.4, 0.55, 1.8], pieces: 46, slabs: 1, seed: 5 },
  rubbleLarge: { shape: 'heap', from: Object.values(RUBBLE), size: [4.6, 1.15, 3.4], pieces: 95, slabs: 4, seed: 9 },
  barrier: { from: 'polyhaven/concrete_road_barrier_02', triangles: [3500, 900, 150] },
  barrierJersey: { from: 'polyhaven/concrete_road_barrier', triangles: [3500, 900, 150] },
  cone: { from: 'pbrpx/3D_Models/PX_Traffic_Cone_01', triangles: [1500, 400, 80] },
  coneBroken: { from: 'pbrpx/3D_Models/PX_Damaged_Traffic_Cone_01', triangles: [2000, 500, 100] },
  bollard: { from: 'pbrpx/3D_Models/PX_Bollard_01', triangles: [1200, 350, 80] },
  hydrant: { from: 'pbrpx/3D_Models/PX_Fire_Hydrant_01', triangles: [5000, 1200, 200] },
  distributionBox: { from: 'pbrpx/3D_Models/PX_Distribution_Box_01', triangles: [1500, 400, 80] },
  utilityBox: { from: 'polyhaven/utility_box_02', triangles: [3000, 800, 120] },
  coveredCar: { from: 'polyhaven/covered_car', triangles: [7000, 2500, 500] },
  tyre: { from: 'polyhaven/old_tyre', triangles: [2000, 600, 150], pivot: 'middle' },
  tyreJunked: { from: 'pbrpx/3D_Models/PX_Junked_Tire_01', triangles: [3000, 900, 200], pivot: 'middle' },
  wheelRim: { from: 'polyhaven/rusted_wheel_rim_01', triangles: [2500, 700, 150], pivot: 'middle' },
  barrelRed: { from: 'polyhaven/Barrel_01', triangles: [2000, 600, 120] },
  barrelBlue: { from: 'polyhaven/barrel_03', triangles: [1400, 500, 100] },
  crate: { from: 'polyhaven/wooden_crate_01', triangles: [3000, 800, 100] },
  crateFruit: { from: 'polyhaven/plastic_crate_02', triangles: [3500, 1000, 150], doubleSided: true },
  cardboardBox: { from: 'polyhaven/cardboard_box_01', triangles: [2500, 600, 80], doubleSided: true },
  trashBag: { from: 'polyhaven/trashbag', triangles: [2000, 600, 120] },
  trashCan: { from: 'polyhaven/metal_trash_can', parts: /_rust(_handle_left|_handle_right)?$/, kit: 'trashCan', triangles: [3000, 800, 150], doubleSided: true },
  trashCanLid: { from: 'polyhaven/metal_trash_can', parts: /_rust_lid$/, kit: 'trashCan', triangles: [1000, 300, 60], doubleSided: true, pivot: 'middle' },
  airConditioner: { from: 'polyhaven/exterior_aircon_unit', parts: /_rusted$/, without: /_02$/, triangles: [4000, 1200, 200], pivot: 'back' },
  streetLamp: { from: 'polyhaven/street_lamp_01', without: /_glass$/, triangles: [5000, 1500, 250] },
  bench: {
    from: 'polyhaven/modular_street_seating', parts: /^(legs_single|legs_double|crossbar|seat|seat_back|back_support_[lr]|arm_rest_0[12])$/,
    offsets: { legs_single: [0.15, 0, 0], legs_double: [-0.15, 0, 0], arm_rest_01: [0.15, -0.1, 0], arm_rest_02: [-0.15, -0.1, 0] },
    triangles: [5000, 1400, 250],
  },
  table: { from: 'polyhaven/painted_wooden_table', triangles: [600, 300, 100] },
  wallLamp: { from: 'polyhaven/street_lamp_02', without: /_glass$/, triangles: [3500, 1000, 200], pivot: 'back' },
  tableSmall: { from: 'polyhaven/wooden_table_02', triangles: [196, 120, 60] },
  buoy: { from: 'polyhaven/ocean_buoy', triangles: [5000, 1500, 250] },
  boulderA: { from: 'polyhaven/namaqualand_boulder_03', triangles: [3000, 800, 120], saturation: 0.3, mean: 0.17 },
  boulderB: { from: 'polyhaven/namaqualand_boulder_04', triangles: [3000, 800, 120], saturation: 0.3, mean: 0.17 },
  fireEscape: {
    from: 'polyhaven/modular_fire_escape', parts: /(railing_middle|platform_railing|platform_middle|stairs)$/, scale: FLOOR / 4.13,
    offsets: { modular_fire_escape_railing_middle: [0, -1, 0], modular_fire_escape_platform_railing: [0, -1, 0], modular_fire_escape_stairs: [0, 4.985, 0] },
    triangles: [7000, 2200, 500], doubleSided: true, pivot: 'back',
  },
  container: { shape: 'container', from: ['polyhaven/container_side', 'polyhaven/blue_metal_plate', 'polyhaven/rusty_metal_05', 'ambientcg/Leaking001'] },
  stallRed: { shape: 'stall', from: STALL, cloth: 'red', seed: 2 },
  stallBlue: { shape: 'stall', from: STALL, cloth: 'blue', seed: 6 },
  palmTall: { shape: 'palm', from: PALM, height: 8.6, radius: 0.2, lean: 0.5, spread: 0.95, seed: 3 },
  palmShort: { shape: 'palm', from: PALM, height: 6.1, radius: 0.21, lean: -0.9, spread: 0.9, seed: 8 },
  pipeStraight: { from: 'polyhaven/modular_industrial_pipes_01', parts: /pipe02$/, kit: 'pipes', triangles: [650, 250, 60] },
  pipeBend: { from: 'polyhaven/modular_industrial_pipes_01', parts: /pipe03$/, kit: 'pipes', triangles: [980, 350, 80] },
  pipeValve: { from: 'polyhaven/modular_industrial_pipes_01', parts: /pipe08$/, kit: 'pipesSmall', triangles: [3000, 800, 120] },
};
