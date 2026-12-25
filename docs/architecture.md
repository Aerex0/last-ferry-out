# Architecture

Third-person arcade chase racer. Plain ES modules, no build step; `three` (0.180.0) and `cannon-es` (0.20.0, the car's
physics) come from jsDelivr through the import map in `index.html`. `npm start` serves, `npm test` runs `node --test`.

## Rules of the codebase

- Modules with state export a `createX(...)` factory; no classes, singletons or globals.
- `ctx = { renderer, scene, camera, track, events, quality, assets, particles }`.
- `src/main.js` owns the frame loop and order: fixed steps of 1/60 s for car, hazards and rules, then one picture
  of the state blended between the last two steps. Modules never import each other's internals; they
  communicate through `player`, `run`, `atmosphere` (plain data passed to `update`) and `events`.
- Logic that can be tested without WebGL must not import `three` (physics, game rules, spawn rules, track, route).
- No allocation in per-frame code: reuse scratch vectors, pools and typed arrays.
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
| `phase` | `'title'`, `'running'`, `'paused'`, `'over'` |
| `outcome` | `null`, `'escaped'`, `'caught'`, `'timeout'` |
| `time, timer` | elapsed seconds, seconds left before timeout |
| `distance, progress` | metres travelled, share of the way to the ferry 0..1 |
| `checkpoints, crashes, damage` | checkpoints passed, heavy crashes, visible damage 0..3 |
| `bestTime, bestDistance, isRecord` | persisted in localStorage; best time is the fastest escape in seconds or `null` |
| `difficulty` | 0..1, rises with time and distance |
| `wave` | `{ s, speed, gap, proximity }`, proximity 0 (far) .. 1 (touching) |

`atmosphere`: result of `sampleAtmosphere(player.s)`, all fields of a `ZONES` entry blended, plus `zone`.

`quality.settings`: `{ pixelRatio, shadowMapSize, reflectionSize (0 = off), particleScale, bloom, sceneryDensity }`.
`quality.level` is `low`, `medium` or `high`. In automatic mode the level follows the frame rate.

## Events

| name | payload | emitted by |
|---|---|---|
| `impact` | `{ heavy, s, x, y, strength }`, strength 0..1 | hazards |
| `debrisLand` | `{ s, x, size, distance }`, size is half the width in metres | hazards, world |
| `nearMiss` | `{ side }` | hazards |
| `jolt` | `{ strength, side }`, the car rolls onto the next loose block, only for show | hazards |
| `land` | `{ force }`, falling speed in m/s, about 5 after a ramp | physics |
| `gear` | `{ gear }` | physics |
| `boost` | `{ active }` | physics |
| `splash` | `{ depth, speed }` | physics, when entering water |
| `checkpoint` | `{ name, bonus }` | game |
| `phase` | `{ phase, outcome }` | game |
| `arrive` | none, the car has stopped beside the ferry | game |
| `zoneAssets` | `{ zone }`, its files can be used now | main |
| `quality` | `{ settings }`, the level has changed | quality |
| `qualityMode` | `{ mode }`: auto, low, medium or high | pause menu |
| `settings` | `{ engine, effects, music, muted }`, volumes 0..1 | screens, once at start and on every change |
| `togglePause` | none | screens |

## Module interfaces

```
vehicle/physics.js   createPlayer(); resetPlayer(player, track); placePlayer(player, track, { s, x, speed, boost });
                     stepPlayer(player, controls, dt, { track, events });
                     applyImpact(player, { heavy, side, bite }) with bite 0 (glancing) .. 1 (head-on);
                     launch(player, verticalSpeed)
vehicle/playerView.js createPlayerView(player) -> { view, remember(), update(alpha) }, the player between two steps
vehicle/vehicle.js   createVehicle(ctx) -> { object, update(dt, player, atmosphere) }
camera/chaseCamera.js createChaseCamera(ctx) -> { update(dt, player, run, input) }
                     followRig.js springs behind the car, shots.js holds the title, look-back, caught and ferry shots,
                     shake.js adds road vibration and jolts
fx/particles.js      createParticles(ctx) -> { noise, air, emit(kind, position, velocity, options?),
                     setCar(position, lamps, brightness), setBeam(position, direction, intensity),
                     update(dt, atmosphere) }
                     kinds: droplet, grit, glass, chunk, mist, smoke, fumes, dust, sparks;
                     position/velocity are world Vector3s, options { size, life, color, count, spread },
                     size is the real width in metres
assets/assets.js     createAssets(ctx) -> { load(group, onProgress?), surface(name), facade(name), decal(name),
                     mapArrays(entries), sky(name), shapes(name), model(name) }
world/world.js       createWorld(ctx) -> { update(dt, player, run, atmosphere), reset() }
hazards/hazards.js   createHazards(ctx) -> { update(dt, player, run), draw(dt, view, run), reset(), openX, blips }
                     update is the fixed step with spawning and collisions, draw runs once per frame;
                     blips: reused array of { s, x, heavy, active } for the minimap; openX: the lane left free ahead
hazards/catalog.js   what can stand in the way: size in metres, weight in tonnes, material, lanes it may block
hazards/materials.js the look of every hazard: SURFACES per part, one weathered material for all of them
hazards/partPool.js  createPartPool(ctx, meshes, material) -> { bounds, begin(), add(name, matrix, color), end() }
hazards/collapseWave.js createCollapseWave(ctx) -> { update(dt, player, run, atmosphere) }
game/game.js         createGame(ctx) -> { run, timeScale, start(player), continueRun(player), togglePause(),
                     controls(input, player, openX), update(dt, player) }
                     controls() returns the input while running; afterwards the car parks itself
input/input.js       createInput(element) -> { steer, throttle, brake, drift, boost, lookBack, update(dt) }
ui/hud.js            createHud(root, ctx) -> { update(dt, player, run, blips) }
ui/screens.js        createScreens(root, { events, run, onStart, onContinue })
audio/audio.js       createAudio(ctx) -> { unlock(), update(dt, player, run, atmosphere) }
post/postProcessing.js createPostProcessing(ctx) -> { setSize(w, h), render(dt, player, run, atmosphere) }
core/quality.js      createQuality({ renderer, events }) -> { level, mode, settings, setRefresh(seconds), update(elapsedSeconds) }
```

## Assets

`assets/manifest.js` lists every texture and model by name with its size in bytes; `assets/groups.js` says which of them
each zone needs. Medium and low quality fetch the half-size files in `assets/small/` where there are any. Rebuild files
and manifest with `scripts/build-assets.sh`, not by hand.

`main.js` waits for the `downtown` group behind the loading screen, then fetches the other zones in the background and
emits `zoneAssets` for each. A zone that fails is asked for again until it arrives. Code that needs a photo registers with
`arrivals.when(zone, job)` (`world/photos/arrivals.js`): jobs run one per frame, because uploading a whole zone at once
would stall driving. Until its photo is there, a surface shows its mean colour and then fades over.

## Glowing materials

Bloom takes only light that a surface gives off itself, never a bright wall. The scene's alpha channel carries it
(`post/emissiveMask.js`): 2 plus the strength of the light on an opaque surface.

- Built-in opaque materials get this by themselves: standard ones from their emissive light, basic ones from their colour.
- An opaque custom shader must write `2.0 + its own light` to alpha, so 2 if it does not glow.
- An additive sprite adds its strength to alpha, never a constant 1: then all of the sprite would count as light, its
  dark parts too.

## Things that break

- **Ground** (`hazards/brokenGround.js`, updated by the world). `groundPlates.js` cuts a pattern of 20 m into plates;
  `groundClocks.js` keeps when each lane of each stretch gives way. Shaders move the plates from those clocks alone, and
  `sinkingProps.js` drops what stood on them. It is only for show: the physics keeps a flat road.
- **Buildings** (`world/bursts.js`). `buildings/burstPlan.js` lists the fronts that come down as the player approaches.
  `burstMotion.js` decides when and how far each piece falls; the shader moves it, and `bursts.js` times dust and sound
  by the same numbers.
- **Great moments** (`world/moments/`). `momentPlan.js` places the crane, the skyscraper and the rest, with their cues.

Keep new places clear of each other: `test/brokenGround.test.js` and `test/bursts.test.js` check part of that.

## Tunnel, hill and ferry

- `world/tunnel/course.js` is the plan of the tunnel in metres from its entrance: which tubes burn, the lay-bys, the
  burning lorry, holes in the vault and the stretch without a roof (`CUT`). Shell, light and hazards all read it.
  `tunnel/cut*.js` build the open stretch, `hazards/tunnelEvents.js` lets pieces and water come down.
- `world/hill/` is the hill over the tunnel. One set of meshes stands over the way in and moves to the way out.
- `route.js` puts `FINISH_LINE` 330 m before the end of the lap and `BERTH` 150 m behind it. After the line the game
  steers the car to the berth, emits `arrive` when it stands, and only then do the results appear. The ferry and its pier
  are in `world/landmarks/`, placed by `landmarkPlan.js`. The rest of the lap is for "Keep driving".

## Shops

`world/buildings/shopfronts.js` lists the shop names with the wall and window display behind each. Names and interiors are
painted once at start (`shopInteriors.js`) on one shared sheet; the facade shader makes the depth. `goodsOutside(board)`
says which prop suits the pavement in front.

## Sound

Nothing is downloaded. `audio/render/` computes every sound in three workers (car, world, music) while the game loads, and
`soundBank.js` collects them. `audio.js` opens the audio context at the first key or tap and passes events on.
`soundscape.js` runs the parts: engine, ambience, effects, collapse, echoes and music. `mixer.js` has the engine, effects
and music volumes and the limiter. In `music/`, `score.js` holds the notes and `director.js` picks movement and
intensity. An error in here switches the sound off and leaves the game running.

## Screens

`ui/screens.js` shows the screen for each `phase` and handles the menu keys; `menuFocus.js` moves the focus with arrows and
Tab. `styles.css` scales the HUD with `--hud` and the menus with `--u`. `index.html` holds back the game's name until its
font is there, for 1.5 s at most.

## Performance budget

16 ms on Intel UHD graphics at 1280x720 internal resolution: at most ~150 draw calls and ~250k triangles for the
main pass, one shadow-casting directional light, one spot light pair for the headlights, no other real lights
except a small fixed pool of point lights. Never add or remove lights at runtime (it recompiles shaders).
