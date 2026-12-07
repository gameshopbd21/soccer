[![make.fun bounty](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/gameshopbd21/soccer/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/gameshopbd21/soccer/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

Entered in the [best soccer game](https://make.fun/bounty/best-soccer-game-20261207-1600) bounty on [make.fun](https://make.fun).

# 🏮 Lantern League: Rooftop Rumble ⚽

An original 6-a-side soccer game played on a floodlit rooftop pitch above a
night skyline — lantern strings overhead, a crowd on the parapet, and two
clubs nobody has met before: the **Ember Foxes** in orange against the
**Moon Moths** in violet. No libraries, no network, every pixel and sound
drawn and synthesized in code; it plays fully offline.

## How to play

Open `game/index.html` in desktop Chrome, or serve the folder with any
static server.

- **WASD / arrows** — move the highlighted Fox
- **Mouse** — aim passes and shots (reticle + dashed lane)
- **Click / J** — weighted pass to the best-placed teammate; without the
  ball, calls the second Fox to press
- **Hold K / right mouse, release** — charge a rising shot into the corner
  you aim at; overcharge and it sails over the bar
- **L** — through ball into space for a runner
- **Space** — lunging tackle (timed steals, stamina cost)
- **Shift** — sprint, on a stamina budget that punishes chasing
- **Q** — switch player · **P** pause · **M** mute · **R** restart

## The match

A complete game, not a drill: two goals with nets and posts, two full teams
with keepers who track, dive, parry and distribute, a broadcast scoreboard
and a 90:00 clock (a 2-minute match), kick-offs, throw-ins, corners, goal
kicks, off-the-post rebounds, confetti goals with a roaring synthesized
crowd, three difficulties (Street / Rooftop / Floodlight), and a full-time
trophy screen with shots, possession, passes, tackles and saves. Level at
90:00? **Golden goal** settles the rooftop.

Teammates stretch into channels and make runs; the Moths press with a hunter
and a lane-screener, dribble away from markers, pass under pressure and
shoot when the angle opens — so shaping a move beats chasing the ball.

## Entry layout

- `game/index.html` — page shell; `game/src/` splits the game by job:
  `config.js` (pitch, clubs, tuning), `input.js` (keyboard + mouse aim),
  `audio.js` (synthesized crowd, whistle, kicks), `world.js` (match state,
  kick-offs, set pieces), `ai.js` (team shape, pressing, carrier plans),
  `physics.js` (ball, passing, charged shots, tackles, rules),
  `render.js` (skyline, lanterns, pitch, kits, scoreboard),
  `main.js` (loop, menus, control mapping, screenshot scenes).
- `screenshots/` — real renders of the game; the first is the cover.
- `main.ts` — copies `game/` + `screenshots/` to `/output` (or
  `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` via `vendor/makefun-game.ts`.
- `vendor/makefun-game.ts` — the kit's library, copied unchanged.

## License

MIT — see [LICENSE](LICENSE).
