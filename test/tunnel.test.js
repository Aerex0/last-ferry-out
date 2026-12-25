import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROAD } from '../src/config.js';
import { GAP_SPACING } from '../src/world/roadLayout.js';
import { LAP_LENGTH } from '../src/world/route.js';
import { archAt, BAYS, bayAt, CUT, emergencyAt, HOLES, hasHole, isOpen, metresOf, ruinAt, TUNNEL, tubeAt } from '../src/world/tunnel/course.js';
import { brinkAt, CROWN, groundAt, hasGround, liningAt, reachAt, slidAt, surfaceAt } from '../src/world/tunnel/cutShape.js';
import { HOLE, holeEdge } from '../src/world/tunnel/hole.js';
import { alongVault, SECTION, TUBES, VAULT_LENGTH, vaultAt } from '../src/world/tunnelSection.js';

const at = (metres, lap = 0) => lap * LAP_LENGTH + TUNNEL.start + metres;
const range = (from, to, step) => Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => from + i * step);

test('the vault is measured the same way by its length and across the road', () => {
  const [, [left, top]] = SECTION;
  assert.deepEqual([alongVault(0).x, alongVault(0).y], [left, top]);
  assert.ok(Math.abs(alongVault(VAULT_LENGTH / 2).x) < 0.01);
  for (const metres of range(0.5, VAULT_LENGTH, 0.7)) {
    const { x, y, outward } = alongVault(metres);
    assert.ok(Math.abs(vaultAt(x).y - y) < 0.01);
    assert.ok(Math.abs(Math.hypot(...outward) - 1) < 1e-6 && outward[1] > 0);
  }
});

test('the tunnel is whole and lit at its entrance, then dark, and open to the sky in the cut', () => {
  for (const metres of range(0, 180, TUBES.spacing)) assert.ok(tubeAt(at(metres), -1) === 1 && tubeAt(at(metres), 1) === 1);
  assert.equal(ruinAt(at(0)), 0);
  assert.equal(ruinAt(at(900)), 1);
  assert.equal(emergencyAt(at(450)), 1);
  assert.equal(emergencyAt(at(900)), 0);
  assert.ok(isOpen(at(900)) && isOpen(at(900, 3)) && !isOpen(at(500)));
});

test('lay-bys, broken arches and holes stand at the same places in every lap', () => {
  const [bay] = BAYS;
  assert.equal(bayAt(at(bay.from + 1), bay.side), bay);
  assert.equal(bayAt(at(bay.from + 1, 2), bay.side), bay);
  assert.equal(bayAt(at(bay.from + 1), -bay.side), undefined);
  assert.equal(bayAt(at(bay.from - 2), bay.side), undefined);
  assert.equal(bayAt(at(bay.from - 2), bay.side, 4), bay);
  assert.deepEqual([archAt(at(874)), archAt(at(907, 1)), archAt(at(885))], [-1, 0, null]);
  const holes = range(0, LAP_LENGTH / GAP_SPACING, 1).filter(hasHole);
  assert.deepEqual(holes.map((index) => HOLES.some((metres) => Math.abs(metresOf((index + 0.5) * GAP_SPACING) - metres) < GAP_SPACING / 2)), HOLES.map(() => true));
});

test('a hole stays within the stretch of vault it belongs to', () => {
  for (const angle of range(0, 2 * Math.PI, 0.02)) {
    const reach = holeEdge(angle);
    assert.ok(reach > 0.4 && reach * HOLE.along < GAP_SPACING / 2 && reach * HOLE.across < 4.5);
  }
});

test('the lining is closed where the cut ends and broken in between', () => {
  for (const side of [-1, 1]) {
    assert.equal(reachAt(CUT.from, side), CROWN);
    assert.equal(reachAt(CUT.to, side), CROWN);
    for (const metres of range(CUT.from + 15, CUT.to - 15, 1)) assert.ok(reachAt(metres, side) < CROWN - 2, `${metres}`);
    const [foot, crown] = [liningAt(0, side), liningAt(CROWN, side)];
    assert.ok(Math.abs(foot.x - side * ROAD.tunnelWall) < 1e-6 && foot.y === 0);
    assert.ok(Math.abs(crown.x) < 0.01);
  }
});

test('earth has slid over the walls of the cut but not onto the road', () => {
  const along = range(CUT.from + 1, CUT.to - 1, 1);
  assert.ok(along.some((metres) => slidAt(metres, 1) === 1) && along.some((metres) => slidAt(metres, -1) === 1));
  for (const metres of along) {
    for (const x of range(-ROAD.halfWidth, ROAD.halfWidth, 0.4)) assert.ok(!hasGround(x, metres));
    for (const side of [-1, 1]) if (hasGround(side * (ROAD.halfWidth + 0.15), metres)) assert.ok(groundAt(side * (ROAD.halfWidth + 0.15), metres) < 2.2);
  }
});

test('the ground of the cut never rises above the old hill and meets it at the brink', () => {
  for (const metres of range(CUT.from - 20, CUT.to + 20, 3)) {
    for (const x of range(-50, 50, 1.7)) assert.ok(groundAt(x, metres) <= surfaceAt(x, metres) + 1e-9);
  }
  for (const side of [-1, 1]) {
    const brink = brinkAt(920, side);
    assert.ok(brink > ROAD.tunnelWall + 2 && brink < 40);
    assert.ok(groundAt(side * (brink - 4), 920) < surfaceAt(side * (brink - 4), 920) - 1);
  }
});
