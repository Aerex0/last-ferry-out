import * as THREE from 'three';

const INTERVAL = 0.09;

/** Dust and masonry thrown off buildings as the collapse wave reaches them. */
export function createCollapseDust({ track, particles }, buildings) {
  const position = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const dust = { size: 7, life: 2.4, count: 3, spread: 5 };
  const chunk = { size: 0.9, life: 1.8, count: 2, spread: 4 };
  let wait = 0;
  let turn = 0;

  const isBreaking = (s, waveS) => s > waveS - 45 && s < waveS + 55;

  const burst = (s, x, height) => {
    const side = Math.sign(x);
    track.toWorld(s, x - side * 2, height * Math.random(), position);
    velocity.set(0, 2 + Math.random() * 4, 0);
    particles.emit('dust', position, velocity, dust);
    track.toWorld(s, x - side * 3, height * (0.4 + 0.6 * Math.random()), position);
    particles.emit('chunk', position, velocity, chunk);
  };

  const burstNext = (waveS, playerS) => {
    let seen = 0;
    for (const { count, data } of buildings) {
      for (let i = 0; i < count; i++) {
        const s = data[i * 4];
        const early = data[i * 4 + 3] && s > playerS + 70 && s < playerS + 250;
        if (!(early || isBreaking(s, waveS)) || seen++ !== turn) continue;
        burst(s, data[i * 4 + 1], data[i * 4 + 2]);
        turn++;
        return;
      }
    }
    turn = 0;
  };

  const update = (dt, playerS, run) => {
    wait -= dt;
    if (wait > 0 || run.phase !== 'running') return;
    wait = INTERVAL;
    burstNext(run.wave.s, playerS);
  };

  return { update };
}
