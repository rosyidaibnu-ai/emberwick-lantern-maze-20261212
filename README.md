# Emberwick — The Lantern Maze Run

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/rosyidaibnu-ai/emberwick-lantern-maze-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/rosyidaibnu-ai/emberwick-lantern-maze-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Entered in the [make.fun best maze game bounty](https://make.fun/bounty/best-maze-game-20261212-1200).

A complete, original maze game for the make.fun "best maze game" bounty.
Guide the lantern keeper through five procedurally generated mazes —
Moss Court, Ember Halls, Frost Vault, Dusk Garden and The Sunken Crown.
Find each maze's Sun Key to unlock the glowing exit gate, pocket gems
hidden in dead ends, dodge patrolling wardens, mind the spike traps and
use portals and compass pulses wisely. Your lantern draws the minimap as
you explore; every run is timed, step-counted and scored against par.

## Play

Serve the folder statically and open `game/index.html`, or:

```sh
node serve.ts   # then open http://localhost:8080
```

- **WASD / arrow keys** — walk · **Shift** — dash (stamina)
- **Space** — compass pulse: golden dots light the route to the key/gate
- **C** — drop/remove a chalk mark · **Click** a corridor to walk there
- **R** — restart level · **1–5** on the title screen jump to a level

Wrong turns cost: wardens hunt when they catch your scent (three hearts,
caught = back to the entrance), spike traps add 5 seconds, and the clock
and step counter never stop. Finish under par with all hearts for 3 stars.

## Structure

- `game/index.html` — page shell; the game is plain static files, offline
- `game/src/config.js` — the five levels: size, wardens, traps, palettes
- `game/src/maze.js` — procedural generation (backtracker + braiding) and
  far-apart placement of key, exit, gems, traps, portals, wardens
- `game/src/pathfind.js` — BFS routes: click-to-walk, warden brains, compass
- `game/src/game.js` — run simulation: keeper, wardens, pickups, scoring
- `game/src/render.js` — fogged board, lantern glow, minimap, HUD, screens
- `game/src/input.js` / `audio.js` / `random.js` — input, WebAudio synth, RNG
- `main.ts` — hands `game/` + `screenshots/` to `/output` with the dossier
- `playtest.mjs` — headless solvability checks for every level and seed

MIT licensed. All art is drawn in code; all sound is synthesized.
