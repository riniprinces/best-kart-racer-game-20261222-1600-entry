[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/riniprinces/best-kart-racer-game-20261222-1600-entry/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/riniprinces/best-kart-racer-game-20261222-1600-entry/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

# Comet Kart: Neon Harbor GP

An original kart racer that runs offline in a desktop browser from static files.
You are Comet, the coral kart with the gold star, starting fourth on an eight kart
grid. Three laps of harbour hairpins stand between you and the finish gantry,
and seven named rivals with their own colours, racing lines and item habits are
trying to cross it first.

## What the brief asked for, and where it is

- **A track:** two full circuits. Neon Harbor GP loops a harbour island with a
  grandstand, a lighthouse sweeper and a dirt shortcut through the boatyard.
  Sunset Canyon Run is a narrower ribbon between mesas with boost pads on the
  descents. Both are closed spline circuits with kerbs, edge lines, centre
  dashes and slow ground off the asphalt.
- **Karts on a grid:** eight karts in two staggered columns behind a chequered
  finish line, under countdown lights. You start fourth, with three rivals to
  hunt and four behind you.
- **Items you pick up:** glowing question boxes sit in rows on the racing line.
  Driving through one starts a short draw, weighted by position: leaders mostly
  get defence, the back of the field gets the comeback tools.
- **A lap counter:** the HUD shows LAP 1/3, your position out of eight, the race
  clock, a live minimap with every kart, live standings, your held item, speed
  and drift charge. Lap banners call out lap two and the final lap.
- **A finish you can cross first:** a red FINISH gantry over the chequered line.
  Cross it after the last lap and the podium shows the top three, the full
  classification, finish times and best laps. The field is balanced so a good
  drive wins: in headless simulation with the player driven by the rival brain,
  Grand Prix races finished first or second in about eighty seconds.

## The racing

- **Drift with intent:** hold Shift into a corner to slide and charge, release
  for a mini turbo. A longer drift charges a stronger boost, shown on the HUD
  bar and by blue sparks.
- **Items that create comebacks:** Comet Boost, Triple Boost, Bubble Shield,
  Starlight Surge, Slick Peel and a Homing Comet that hunts the kart ahead.
  One hit spins a kart exactly once. A shield pops instead. Starlight makes
  you briefly fast and untouchable, and spinning anyone you touch.
- **Lines worth learning:** boost pads reward the racing line, grass and sand
  cap your speed hard, and the boatyard shortcut is quick dirt rather than a
  free gift. Rivals lift for curvature, drift the sharp corners, drop peels
  when you close in and fire comets only with a clear target.
- **Feel:** countdown lights, engine sound that follows speed, pickup chimes,
  boost flames, drift smoke, off track dust, confetti at the finish and a
  podium fanfare. All sound is synthesised with WebAudio. There are no audio
  files, image files or network requests at all.

## Controls

- Arrows or W A S D: drive, steer, brake and reverse
- Shift: drift, release for boost
- Space (or E): use the held item
- Mouse: every menu, pause and podium button. Optional mouse steering can be
  switched on in the menu or with M, then holding the pointer drives and the
  kart turns toward it
- P or Escape: pause. R: restart. N: mute

The menu also picks the circuit, the field strength (Cruise, Grand Prix or
Turbo) and the race length (2, 3 or 5 laps).

## Run it

Serve the game folder with any static server and open it in desktop Chrome:

    node serve.ts
    # then open http://localhost:8080

Or serve `game/` directly. The hand in program is `main.ts` at the repository
root (Node 22, standard library only). It validates the entry, copies `game/`
and `screenshots/` to the output directory and writes `dossier.json` with the
vendored make.fun library:

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

## Screenshots

Real renders of the game code, staged through deterministic shot states
(`?shot=grid`, `?shot=race`, `?shot=final`, `?shot=podium`, listed in
`shots.json`):

1. `1-grid-start.jpg`: the eight kart grid, countdown lights, finish gantry,
   lap counter and item boxes down the start straight.
2. `2-item-race.jpg`: lap two in the pack, Homing Comet held and one already
   in flight, a rival shield, a dropped peel and a fresh row of item boxes.
3. `3-final-lap.jpg`: leading on lap three with shield and boost, rivals
   behind, the finish gantry in sight.
4. `4-podium.jpg`: the win screen with podium, full classification, finish
   times and best laps.

## Source layout

The game source is split by job under `game/src/`:

- `config.js`: racers, items, difficulties, physics tuning, small helpers
- `track.js`: both circuits, spline geometry, surfaces, grid, item rows, scenery
- `karts.js`: kart state, arcade physics, drifting, rival driving, collisions
- `items.js`: item boxes, the position weighted draw, peels and homing comets
- `render.js`: harbour world, karts, item boxes, effects, all canvas drawn
- `hud.js`: lap and position, minimap, standings, menus, countdown, podium
- `audio.js`: synthesised engine and effects with WebAudio
- `input.js`: keyboard driving and mouse buttons plus optional mouse steering
- `main.js`: race director, state machine, particles, camera, shot staging

`vendor/makefun-game.ts` is the kit library, copied unchanged. MIT licensed.
