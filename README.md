[![MakeFun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/xnightgarap-95jp/best-racing-game-20261202-2000-v2/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/xnightgarap-95jp/best-racing-game-20261202-2000-v2/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Saltwind Sprint

A 3-lap sprint race around a salt-flat circuit, built for [make.fun's best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000). Eight cars on the grid, one of three cars to pick, and a hairpin — the Salt Hook — that punishes anyone who brakes late.

## How to play

Serve the game and open it in a desktop browser:

```sh
node serve.ts
# open http://localhost:8080
```

Pick a car on the title screen with `1`, `2` or `3` (or click its card), then press `Space` to race.

- **Steer:** `←` `→` or `A` `D`
- **Throttle:** `W` or `↑`
- **Brake:** `S` or `↓`
- **Pause:** `P` or `Esc`
- **Sound:** `M`

## The cars

| Car | Top speed | Acceleration | Grip |
| --- | --- | --- | --- |
| Dune Fox | balanced | balanced | balanced |
| Salt Rocket | fastest | slowest | loosest |
| Gullwing | slowest | balanced | strongest |

The rivals each drive their own pace and rubber-band toward you, so the pack stays close for the whole race instead of spreading out.

## What makes the race

- **Braking matters:** corners shove the car outward; arrive at the Salt Hook too fast and the salt eats your speed. Brake early, hold the line, carry speed out.
- **Drift reads without sound:** hard steering at speed steps the tail out, kicks up dust and leaves skid marks on the salt.
- **A start that feels like a start:** 3-2-1 lights with beeps, then GO.
- **The race is complete:** lap counter, live position (P1–P8), speed readout, race and best-lap times, a minimap of the whole circuit, a checkered start/finish line under a gantry, and a results table when the third lap ends.

## Files

- `game/index.html` — the page; `game/src/` holds one job per file: `config.js` (tuning), `track.js` (the circuit), `cars.js` (the cars), `race.js` (grid, countdown, driving, laps), `render.js` (pseudo-3D road, cars, HUD), `input.js`, `audio.js` (synthesised engine and beeps), `shots.js` (staged screenshot scenes), `main.js` (boot and loop).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored `vendor/makefun-game.ts`.
- `screenshots/` — four real renders of the game's own code: title grid, mid-race pack, drift through the Hook, and the finish.
- `shots.json` — the `?shot=` scenes behind those screenshots.

Everything is standard library only (Node 22) and runs offline: no network request, no vendored engine.
