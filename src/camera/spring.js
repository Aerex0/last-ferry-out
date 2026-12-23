/** Critically damped spring: converges without overshoot, frame-rate independent. */
export function createSpring(omega, value = 0) {
  return {
    value,
    velocity: 0,
    snap(target) {
      this.value = target;
      this.velocity = 0;
      return target;
    },
    update(target, dt) {
      const offset = this.value - target;
      const step = (this.velocity + omega * offset) * dt;
      const decay = Math.exp(-omega * dt);
      this.value = target + (offset + step) * decay;
      this.velocity = (this.velocity - omega * step) * decay;
      return this.value;
    },
  };
}
