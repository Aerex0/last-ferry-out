/** Holes in the vault: half their length and width in metres. Shared by the shader that cuts them and the rim built around them. */
export const HOLE = { along: 4.5, across: 2.8 };
/** [bumps around the hole, how far they reach, where they begin] */
const WAVES = [[3, 0.13, 1.1], [5, 0.1, 4.2], [9, 0.07, 0.7], [17, 0.05, 2.0], [31, 0.03, 5.1]];

/** How far the edge lies from the middle as a share of HOLE, in this direction: 0 is forward, a quarter turn to the right. */
export const holeEdge = (angle) => WAVES.reduce((reach, [bumps, size, phase]) => reach + size * Math.sin(bumps * angle + phase), 1);

export const HOLE_PARS = `
float holeEdge(float angle) { return 1.0 + ${WAVES.map(([bumps, size, phase]) => `${size} * sin(${bumps}.0 * angle + ${phase.toFixed(1)})`).join(' + ')}; }`;
