import * as THREE from 'three';
import { createActors } from './actors.js';
import { createMomentClock } from './momentClock.js';
import { MOMENTS } from './momentPlan.js';

const SHOWN_BEFORE = 300;
const SHOWN_AFTER = 430;
const CAVE_IN = MOMENTS.findIndex(({ name }) => name === 'tunnelCaveIn');
const ROCK_LANDS_AFTER = 35;

/** Plays the scripted set-pieces and announces every crash through `debrisLand` and dust. */
export function createMoments({ scene, track, events, particles }, materials, models) {
  const builders = createActors(track, materials, models);
  const actors = MOMENTS.map(({ name }) => builders[name]());
  for (const { meshes } of actors) {
    for (const mesh of meshes) {
      mesh.visible = false;
      scene.add(mesh);
    }
  }
  const clock = createMomentClock(MOMENTS);
  const position = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const dust = { size: 7, life: 3.2, count: 1, spread: 6 };
  const chunks = { size: 0.9, life: 1.7, count: 1, spread: 4 };
  let playerS = 0;
  let rocksDown = 0;

  const crash = (s, x, y, size, amount) => {
    track.toWorld(s, x, y, position);
    velocity.set(0, 2.5 + size * 0.5, 0);
    dust.size = 4 + size * 1.7;
    dust.spread = 2 + size * 1.6;
    dust.count = amount;
    particles.emit('dust', position, velocity, dust);
    chunks.count = Math.ceil(amount / 3);
    particles.emit('chunk', position, velocity, chunks);
    events.emit('debrisLand', { s, x, size, distance: Math.abs(s - playerS) });
  };

  const onCue = (_moment, state, cue) => crash(state.base + cue.ahead, cue.x, cue.y, cue.size, cue.dust);

  const landRocks = (base, playing) => {
    const { rocks } = actors[CAVE_IN];
    if (!playing) rocksDown = 0;
    while (playing && rocksDown < rocks.length && playerS > base + rocks[rocksDown].ahead + ROCK_LANDS_AFTER) {
      const rock = rocks[rocksDown++];
      crash(base + rock.ahead, rock.x, 0.6, rock.size, rocksDown % 2 ? 3 : 1);
    }
  };

  const update = (dt, s, atmosphere) => {
    playerS = s;
    clock.advance(dt, s, onCue);
    for (let i = 0; i < MOMENTS.length; i++) {
      const { base, time, playing } = clock.states[i];
      const ahead = base - s;
      const inside = i === CAVE_IN;
      const visible = ahead < (inside ? 0 : SHOWN_BEFORE) && ahead > -SHOWN_AFTER && atmosphere.enclosed > 0.5 === inside;
      for (const mesh of actors[i].meshes) mesh.visible = visible;
      if (visible) actors[i].pose(base, time, s);
    }
    landRocks(clock.states[CAVE_IN].base, clock.states[CAVE_IN].playing);
  };

  return { update };
}
