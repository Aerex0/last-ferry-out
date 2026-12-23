# Last Ferry Out

A third-person arcade chase racer in the browser: outrun a collapsing city in a hypercar and reach the
ferry terminal before the dust front, or the clock, catches you.

## Run

```
npm run play  # opens the game in its own window on the fastest GPU (Linux)
npm start     # serves the folder on http://localhost:8080
npm test      # unit tests for the logic that needs no browser
```

No build step. A browser with WebGL2 and a network connection (three.js comes from jsDelivr) is enough.

## Controls

| Action | Keys | Gamepad |
|---|---|---|
| Drive and swerve | WASD or arrows | left stick, triggers |
| Boost | Shift | X or RB |
| Handbrake drift | Space | A |
| Look back | C | Y |
| Pause | Esc or P | Start |
| Restart | R (paused or results) | A (results) |
| Mute | M | |

On touch screens throttle is automatic: slide a thumb sideways to steer (a held BOOST or DRIFT button steers
too), and tap the pause button for the menu, where tilt steering can be switched on.

## Rules

Reach the ferry terminal before the collapse or the clock does. Heavy crashes cost ground, checkpoints add time
and push the collapse back, and the chase tightens the further you get. Balance lives in `RULES` in
`src/config.js` and is checked by simulated drivers in `test/balance.test.js`.

## Structure

| Folder | Holds |
|---|---|
| `src/core` | events, maths, adaptive quality |
| `src/world` | track, route, zones, streamed scenery |
| `src/vehicle`, `src/camera` | car physics and model, chase camera |
| `src/hazards`, `src/game` | obstacles, collapse front, rules |
| `src/fx`, `src/post` | particles, bloom and final image pass |
| `src/ui`, `src/input`, `src/audio` | HUD and screens, controls, synthesised sound |

`docs/architecture.md` describes how the modules talk to each other; tunables live in `src/config.js`.

## Adding a zone

1. Add an entry to `ZONES` in `src/world/zones.js`: copy an existing one and change its colours and weather.
2. Add a scenery builder in `src/world/scenery/` and name it in the entry's `scenery` field, or reuse one.
3. Add a leg to `LEGS` in `src/world/route.js` with its zone, length, waypoint and icon.
4. For a new icon, add an SVG path to `src/ui/icons.js`.
