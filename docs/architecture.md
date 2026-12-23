# Architecture

Third-person arcade chase racer. Plain ES modules, no build step; `three` (0.180.0) comes from the
jsDelivr import map in `index.html` (`three`, `three/addons/`). `npm start` serves, `npm test` runs `node --test`.

## Rules of the codebase

- Every module exports one `createX(ctx)` factory; no classes, singletons or globals.
- `ctx = { renderer, scene, camera, track, events, quality, particles }`.
- `src/main.js` owns the frame loop and order. Modules never import each other's internals; they
  communicate through `player`, `run`, `atmosphere` (plain data passed to `update`) and `events`.
- Logic that can be tested without WebGL must not import `three` (physics, game rules, spawn rules, track, route).
- No allocation in per-frame code: reuse scratch vectors, pools and typed arrays.
- The scene's alpha tells bloom what gives off light (`post/emissiveMask.js`): opaque custom shaders write 2 plus their
  own light, additive ones their strength, never a constant 1.
- Tunables live in `src/config.js`, zone looks in `src/world/zones.js`, the route in `src/world/route.js`.

## Spaces

Track space is `{ s, x, y }`: metres along the route, metres right of centre, height. Gameplay happens only
in track space. `track.toWorld(s, x, y, target)` and `track.yaw(s)` convert to world space (three convention:
forward is -Z, `rotation.y = yaw`). The ground is flat at world y = 0. Yaw stays within ±0.55 rad.

Road: 4 lanes of 3.6 m (`laneCenter(0..3)`), asphalt to |x| = 7.6, sidewalk to 12, buildings from 16.
Tunnel walls at 9.2. The player is clamped to |x| <= 6.6.

## Shared data

`player` (owned by `vehicle/physics.js`, others only read it, or call its exported functions):

| field | meaning |
|---|---|
| `s, x, y` | track position; y is the height of the wheels above ground |
| `yaw` | body yaw relative to the track, radians |
| `speed, lateralSpeed, verticalSpeed` | m/s |
| `steer, throttle, brake` | smoothed input, steer -1 (left)..1 (right), others 0..1 |
| `rpm, gear` | rpm 0..1 of redline, gear 1..7 |
| `boost, boosting` | boost meter 0..1, active flag |
| `drifting, slip` | flag, tyre slip 0..1 (drives smoke and screech) |
| `grounded, compression` | flag, suspension compression -1..1 |
| `waterDepth` | metres of water under the car |
| `stun` | seconds of lost control left after a crash |

`run` (owned by `game/game.js`):

| field | meaning |
|---|---|
| `phase` | `'title'`, `'running'`, `'over'` |
| `outcome` | `null`, `'escaped'`, `'caught'`, `'wrecked'`, `'timeout'` |
| `time, timer` | elapsed seconds, seconds left before timeout |
| `distance, crashes` | metres travelled, heavy crashes so far |
| `bestTime, bestDistance, isRecord` | persisted in localStorage; best time is the fastest escape in seconds or `null` |
| `difficulty` | 0..1, rises with time and distance |
| `wave` | `{ s, speed, gap, proximity }`, proximity 0 (far) .. 1 (touching) |

`atmosphere`: result of `sampleAtmosphere(player.s)`, all fields of a `ZONES` entry blended, plus `zone`.

`quality.settings`: `{ pixelRatio, shadowMapSize, reflectionSize (0 = off), particleScale, bloom, sceneryDensity }`.

## Events

| name | payload | emitted by |
|---|---|---|
| `impact` | `{ heavy, s, x, y, strength }`, strength 0..1 | hazards |
| `debrisLand` | `{ s, x, size, distance }`, size is half the width in metres | hazards, world |
| `nearMiss` | `{ side }` | hazards |
| `land` | `{ force }`, falling speed in m/s, about 5 after a ramp | physics |
| `gear` | `{ gear }` | physics |
| `boost` | `{ active }` | physics |
| `splash` | `{ depth, speed }` | physics, when entering water |
| `checkpoint` | `{ name, bonus }` | game |
| `phase` | `{ phase, outcome }` | game |
| `quality` | `{ settings }` | quality |

## Module interfaces

```
vehicle/physics.js   createPlayer(); resetPlayer(player, track); placePlayer(player, track, { s, x, speed, boost });
                     stepPlayer(player, controls, dt, { track, events });
                     applyImpact(player, { heavy, side, bite }) with bite 0 (glancing) .. 1 (head-on);
                     launch(player, verticalSpeed)
vehicle/playerView.js createPlayerView(player) -> { view, remember(), update(alpha) }, the player between two steps
vehicle/vehicle.js   createVehicle(ctx) -> { object, update(dt, player, atmosphere) }
camera/chaseCamera.js createChaseCamera(ctx) -> { update(dt, player, run, input) }
                     followRig.js springs behind the car, shots.js holds the title, look-back and caught shots,
                     shake.js adds road vibration and jolts
fx/particles.js      createParticles(ctx) -> { noise, emit(kind, position, velocity, options?),
                     setCar(position, lamps, brightness), update(dt, atmosphere) }
                     kinds: droplet, grit, glass, chunk, mist, smoke, fumes, dust, sparks, fire;
                     position/velocity are world Vector3s, options { size, life, color, count, spread },
                     size is the real width in metres
world/world.js       createWorld(ctx) -> { update(dt, player, run, atmosphere), reset() }
hazards/hazards.js   createHazards(ctx) -> { update(dt, player, run), draw(dt, view, run), reset(), blips }
                     update is the fixed step with spawning and collisions, draw runs once per frame;
                     blips: reused array of { s, x, heavy, active } for the minimap
hazards/catalog.js   what can stand in the way: size in metres, weight in tonnes, material, lanes it may block
hazards/materials.js the look of every hazard: SURFACES per part, one weathered material for all of them
hazards/partPool.js  createPartPool(scene, meshes, material) -> { bounds, begin(), add(name, matrix, color), end() }
hazards/collapseWave.js createCollapseWave(ctx) -> { update(dt, player, run, atmosphere) }
game/game.js         createGame(ctx) -> { run, start(player), continueRun(player), controls(input), update(dt, player) }
                     controls() returns the input, or neutral controls when not running
input/input.js       createInput(element) -> { steer, throttle, brake, drift, boost, lookBack, update(dt) }
ui/hud.js            createHud(root, ctx) -> { update(dt, player, run, blips) }
ui/screens.js        createScreens(root, { events, run, onStart, onContinue })
audio/audio.js       createAudio(ctx) -> { unlock(), update(dt, player, run, atmosphere) }
post/postProcessing.js createPostProcessing(ctx) -> { setSize(w, h), render(dt, player, run, atmosphere) }
core/quality.js      createQuality({ renderer, events }) -> { level, settings, update(elapsedSeconds) }
```

## Performance budget

16 ms on Intel UHD graphics at 1280x720 internal resolution: at most ~150 draw calls and ~250k triangles for the
main pass, one shadow-casting directional light, one spot light pair for the headlights, no other real lights
except a small fixed pool of point lights. Never add or remove lights at runtime (it recompiles shaders).
