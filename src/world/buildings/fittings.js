import { createDamageField } from './damage.js';
import { layoutTiers } from './footprints.js';
import { chance, createSections } from './sections.js';
import { FLOOR } from './surface.js';

/** How much wall a fitting needs between itself and the nearest hole, in metres. */
const CLEARANCE = 1.2;
const COOLED = 0.12;
/** Coolers hang between the windows of two floors, this far below the upper floor's level. */
const COOLER_DROP = 0.42;

/** Things on a building's walls, in the building's own space: { kind, x, y, z, yaw, section, foot }. */
export function wallFittings(spec) {
  const field = createDamageField(spec);
  const sectionAt = createSections(spec);
  const fittings = [];

  const hang = (kind, { a, b, normal }, share, floor, drop) => {
    const [x, z] = [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
    const y = floor * FLOOR - drop;
    if (field(x, y + 1, z) < CLEARANCE) return;
    const { index, foot } = sectionAt(floor);
    fittings.push({ kind, x, y, z, yaw: Math.atan2(normal[0], normal[2]), section: index, foot: foot - y });
  };

  for (const { tier, bays, base } of layoutTiers(spec)) {
    bays.forEach((bay, i) => {
      if (!bay.visible || !bay.wide) return;
      const hasEscape = base === 0 && i === spec.fireEscape;
      for (let floor = Math.max(1, base); floor < base + tier.floors; floor++) {
        if (hasEscape) hang('fireEscape', bay, 0.5, floor, 0);
        else if (spec.style !== 'glass' && chance(i + base, floor + spec.seed) < COOLED) hang('airConditioner', bay, 0.3 + 0.4 * chance(floor, i), floor, COOLER_DROP);
      }
    });
  }
  return fittings;
}
