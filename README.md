# Golden Hour Angler

[![make.fun](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/bayusd/golden-hour-angler/rank.svg)](https://make.fun)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/bayusd/golden-hour-angler/reward.svg)](https://make.fun)

Entered in the [make.fun](https://make.fun) best-fishing-game competition.


One sunset, three zones, a logbook to fill. A complete fishing game that
runs in a desktop browser from static files — no network, no build step,
keyboard and mouse. All art and sound are generated in code: a cinematic
sunset over the water, a dock and angler in the foreground, seven fish
with distinct silhouettes, and procedural WebAudio (cast whoosh, splash,
bite plip, reel clicks, catch jingle, lapping-water ambience).

## How to play

Open `game/index.html` in Chrome, or serve it: `node serve.ts` then
http://localhost:8080. Press **PLAY** (goes fullscreen, landscape).

- **Cast** — hold SPACE or the mouse to charge the power meter, release
  to throw. Power picks the zone, and each zone gates its own species:
  the **Shallows** (common fish), **Midwater** (better fish) and **The
  Deep** (rare giants). The target ring and zone label preview the landing.
- **Bite** — the bobber dips, a red ring shrinks: click / SPACE inside
  the reaction window (800 ms for a perch, 480 ms for the legend) to hook.
  Too early yanks the lure away; too late and it nibbles and leaves.
- **Reel fight** — hold to reel (tension rises, fish stamina drains),
  release to rest (tension falls, fish recovers a little). Sustained
  tension above your line strength snaps the line; slack line for too
  long lets the fish spit the hook. Surges are telegraphed — a warning
  banner and splash give you 0.75 s to release before the spike.
  Fatigue guarantees every fight resolves.
- **Catch counted, day logged** — the HUD counter and the on-screen day
  log record every catch with species, weight and value, plus the day
  total. The reveal card celebrates each fish.
- **Shop** — spend coins on a braided line (+35 strength/level), a glow
  lure (faster bites, rarer fish) and a carbon rod (+30% reel power).
- **Win / lose** — earn **150 coins** of fish before the 3:30 day timer
  (the light) runs out. Reach it and the day is golden; fall short and
  the light fades. Either way, fish another day.
- **Keys** — SPACE/mouse cast-hook-reel, S shop, P/Esc pause, M mute,
  R restart. Settings (sound, volume) live in the menu and pause screen.

## The seven species

| Species | Zones | Rarity | Value (coins) |
|---|---|---|---|
| Amber Perch | shallows | common | 3–6 |
| Coral Snapper | shallows, midwater | common | 6–10 |
| Silver Dart | all | uncommon | 10–16 |
| Emerald Pike | midwater, deep | uncommon | 16–28 |
| Violet Ribbon Eel | midwater, deep | rare | 24–40 |
| Crimson Koi | deep | epic | 70–120 |
| Golden Leviathan | deep | legendary (4.2% of deep catches) | 200–320 |

## Design bench (measured, not vibes)

Parameters were locked against a Monte Carlo bench of the cast/bite/reel
model (`fishing_bench.py`, design skill) before the build:

```
PASS skilled catch 55-85%: 79.8%
PASS random catch <=25%: 3.7%
PASS skill delta >=30pp: 76pp
PASS no timeouts: 0
PASS EV ladder increasing: 6.2/17.2/52.9
PASS rarest <=5% deep catches: 4.2%
mean fight skilled 18.4s random 2.6s
BENCH PASS
```

The game implements the same model: zone-gated species tables whose
expected values are ≈6.2 / 17.2 / 52.9 coins (shallows / midwater /
deep), telegraphed bite windows of 480–800 ms by rarity, and the reel
tension model above (reel raises tension and drains stamina, resting
drops tension, sustained over-tension snaps, long slack escapes,
telegraphed surges, fatigue ends every fight).

## Verify it yourself

- `node tools/bot-playtest.mjs --shots` — drives the real game in
  headless Chrome: a skilled bot must win a day, an idle bot must lose,
  restart must reset, a soak day must resolve, with zero console errors
  and zero external requests; also captures the four screenshots from
  the game's staged `?shot=` states. Result: `tools/bot-result.json`.
- `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` — builds the
  dossier exactly as the grader does.

## Layout

- `main.ts` — entry program: copies `game/` + `screenshots/` to the
  output and writes `dossier.json` via `vendor/makefun-game.ts` (kit copy).
- `game/index.html` + `game/src/` — the game: `species.js` (tables and
  economy), `art.js` (all canvas artwork), `audio.js` (procedural
  WebAudio), `game.js` (loop, HUD, log, shop, states).
- `screenshots/` — four real renders of the game (cover fight, deep
  bite, catch reveal, tackle shop).
- `tools/bot-playtest.mjs` — automated playtest and screenshot capture.

MIT licensed (see `LICENSE`). Original idea, art, sounds and names.
