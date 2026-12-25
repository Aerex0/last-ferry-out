/** How the body bounces on its springs over the edge of a block in the road: how fast it is thrown up in m/s, stiffness, damping. */
const BOUNCE = { throw: 0.42, stiffness: 420, damping: 11 };
/** The spring runs away when it is taken in steps much longer than this. */
const LONGEST_STEP = 1 / 60;

export function createBodyBounce(events) {
  const bounce = { height: 0, side: 1, update };
  let speed = 0;

  events.on('jolt', ({ strength, side }) => {
    speed += BOUNCE.throw * strength;
    bounce.side = side;
  });

  function update(dt) {
    const steps = Math.max(1, Math.ceil(dt / LONGEST_STEP - 1e-6));
    const step = dt / steps;
    for (let i = 0; i < steps; i++) {
      speed -= (BOUNCE.stiffness * bounce.height + BOUNCE.damping * speed) * step;
      bounce.height += speed * step;
    }
  }

  return bounce;
}
