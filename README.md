# Voidrunner — Chart the Verge

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/abuzakar-cloud/voidrunner/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/abuzakar-cloud/voidrunner/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

An entry for make.fun's [best space exploration game bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

**Voidrunner** — you are the cartographer-pilot of the survey ship *Kestrel's Wake*,
mapping the uncharted Verge sector. Chart all 8 planets, harvest what they offer,
and don't run dry: fuel burns on every thrust, and refuelling at Haven Station
costs credits you earn from the worlds you survey.

## Play

Open `game/index.html` in a desktop browser — no build step, no network, all art
procedural on canvas and all sound synthesized with WebAudio.

- **WASD / arrows** — thrust (the ship drifts: plan your burns)
- **Click a planet** — set a nav target (dashed course line)
- **E** — scan a planet in range (reveals its resource; some hide anomalies)
- **H** — harvest a charted planet for credits
- **R** — refuel at Haven Station (10 credits per 25 fuel)
- **P** — pause · **M** — mute

Win by charting all 8 planets and returning home to file the survey.
Run out of fuel in open space and the run ends stranded.

## Layout

- `game/index.html` — the page; `game/src/` holds one job per file:
  `main.js` (loop + screens), `world.js` (seeded sector + planets),
  `physics.js` (thrust, drift, fuel, scan/harvest/refuel economy),
  `render.js` (canvas painting), `input.js` (keyboard + mouse),
  `hud.js` (top bar, captain's log, prompts, screens), `audio.js` (WebAudio bleeps),
  `shots.js` (scene staging for screenshots, same live game)
- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to `/output`
  and writes `/output/dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — 4 real renders of the game: cover (en route to ringed Halcyon),
  scan (anomaly found on Veyra), station (docked refuel at Haven), complete (SECTOR CHARTED)

## Screenshots

| Cover | Scan |
|---|---|
| ![cover](screenshots/1-cover.jpg) | ![scan](screenshots/2-scan.png) |

| Station | Complete |
|---|---|
| ![station](screenshots/3-station.png) | ![complete](screenshots/4-complete.png) |

## License

MIT — see [LICENSE](LICENSE).
