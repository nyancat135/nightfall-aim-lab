# NIGHTFALL AIM LAB

A complete first-person-only browser 3D aim trainer. Built for **Nyan_Cat** (`nyancat135`) in the tactical dark style of Operation Nightfall, with 36 real training modes, 9 Operation Nightfall weapon models, a guided AI sensitivity maker, daily ops, warmups, progression, and installable PWA support.

- **Live app:** https://nightfall-aim-lab-vp03me.freebuff.site
- **Repo:** https://github.com/nyancat135/nightfall-aim-lab
- **Stack:** Vite 6 · React 19 · TypeScript (strict) · Three.js 0.180 · lucide-react · Fontsource (Barlow Condensed, Inter, JetBrains Mono)

> **First person only.** There is no third-person camera and no toggle. Every run renders the weapon as a first-person viewmodel with gloved hands, sleeves, muzzle flash, recoil kick, sway, bob, reload motion, and slide / bolt / pump cycles.

---

## What is in the game

- **Name login + animated welcome** — enter a callsign once, see an animated "WELCOME, `<NAME>`" screen, then enter the lab. Everything is saved on the device.
- **36 training modes in 7 categories** — each with its own rules, spawn logic, scoring, icon, description, briefing sheet, best score, tier and difficulty.
- **Per-mode settings** — time (15s / 30s / 60s / 120s / custom 5–900s / endless), difficulty (Easy / Normal / Hard / Insane), target size and target speed sliders, and weapon picker (filtered by the mode's weapon rule). Saved per mode.
- **Brutal but readable difficulty scaling** — difficulty changes target size, target speed, spawn rate and score multiplier. Easy ×0.90, Normal ×1.00, Hard ×1.25, Insane ×1.60.
- **AI sensitivity maker** — four calibrated first-person tests, a plain-language report, eDPI, cm/360, "too low / best / too high" slider, one-click apply, and equivalent settings for CS2, Apex Legends, Valorant, Fortnite, Overwatch 2 and Rainbow Six Siege.
- **Customisation** — crosshair builder (colour presets, size, gap, thickness, dot, outline) with a live 3D preview, FOV slider (65–110°), UI scale, invert-Y, mouse DPI, and volume sliders for hits, misses and music.
- **Full keybind screen** — rebind strafe left/right, jump, lean left/right and reload with conflict swapping and a reset button.
- **HUD and feedback** — score, streak and combo multiplier, accuracy, hits per minute, time on target, reaction time, hit markers, floating score popups, tracer rounds, impact particles, muzzle light, scope overlay for the AWP, boss health bar, daily target bar, and a live mode prompt.
- **End-of-run summary** — S/A/B/C/D grade, par and grade bar, personal best and previous best, Silver → Nightfall tier progress, six stat tiles, run history strip, Retry and Back buttons, plus "Next warmup step" during warmups.
- **Pause menu (Esc)** — Resume, Restart, Settings, Finish run and Quit. Releasing pointer lock also pauses safely.
- **Daily Op** — one deterministic mode per calendar day (seeded RNG, fixed loadout), a score to beat, a reset countdown, a seven-day strip and daily history.
- **Warmup routine** — three 15-second drills back to back (Flick → Track → Speed), 45 seconds in total.
- **Progress** — operator rank, 36-mode completion, category ratings, recent-score trend graph (last 20 runs), full per-mode bests and last-run values.
- **Persistence** — name, settings, every mode's config, bests, tiers, run history (last 60), daily records, warmup count and last sensitivity report are stored in `localStorage`.
- **PWA** — web manifest, four generated icons, theme colour and a runtime-caching service worker registered in production. Install it from the browser's "Install app" / "Add to Home Screen".

---

## The 36 modes

| Category | Modes |
| --- | --- |
| **Flicking (7)** | **Static Flick** — one target at a time, 100/hit · **Gridshot** — three active orbs on a six-cell grid · **Long Range Flick** — wide flicks to far targets, 110/hit · **Micro Flick** — tiny close targets · **Wide Flicks** — far-left / far-right alternation · **Angle Snap** — diagonal corners with sharp stops · **Target Switch** — hit the bright orb, never the dim decoy |
| **Tracking (6)** | **Smooth Tracking** — one smoothly drifting orb · **Strafe Tracking** — follow a sparring bot's strafes · **Air Tracking** — track a bouncing orb under gravity · **Mid-Range Tracking** — smaller, layered curves · **Orbit Tracking** — follow a 3D oval orbit · **Micro Tracking** — tiny close-range weaving orb |
| **Precision (6)** | **Micro Shot** — small mid-range targets · **Headshot Dot** — boards where only the head circle counts · **One Tap** — semi-auto pistols only, one target at a time · **Sentry** — break the glowing weak point; armour shots bounce · **Pixel Hunt** — very small far targets (AWP scoped by default) · **Deadeye** — shrinking target, smaller = more points |
| **Speed (7)** | **Speed Shot** — fast random targets that expire · **Blink** — targets vanish in under a second · **Double Tap** — two hits per orb (60 + 140) · **Spinner** — three orbs orbiting a ring · **Reaction** — random delay, then react and fire · **Phase Shift** — shoot only while the orb is solid · **Punisher** — −50 points for every miss, targets relocate |
| **Movement (4)** | **Strafe Shot** — move with A/D; hits on the move score 130 vs 70 standing · **Counter-Strafe** — strafe, brake by tapping the opposite key, then fire · **Jump Shot** — only airborne hits count · **Peek Shot** — boards slide out around a steel barrier; you can lean with Q/E |
| **Recoil & Spray (4)** | **Spray Control** — hold a full-auto spray on the scoring plate · **Recoil Reset** — three-round bursts, release, let the view recover · **Burst Control** — two-round bursts on a sliding plate · **Spray Transfer** — six rounds on the active plate, then switch plates |
| **Special (2)** | **The Warden** — boss round with orbiting weak points and a health bar; each kill adds +600 · **Nightfall Gauntlet** — rotates Flick → Track → Precision every 10 seconds |

Every mode supports Easy / Normal / Hard / Insane, target size and speed sliders, and a saved best score with a Bronze → Silver → Gold → Platinum → Diamond → Nightfall tier based on score vs par.

---

## Weapons — reused from Operation Nightfall

The game reuses the actual **Weapons Pack Lowpoly Pro** nodes that Operation Nightfall uses from `nyancat135/operation-nightfall` (`public/assets/weapons-pack/`). The GLTF scene, binary buffer, textures, icons and licence were copied into `public/assets/weapons-pack/`. **The Operation Nightfall repo was only read, never modified.**

| Weapon | Nightfall node | Fire mode | RPM | Mag | Reload | ADS zoom | Feel |
| --- | --- | --- | --- | --- | --- | --- | --- |
| AK-47 (no scope) | `ThirdPersonAK47` | Auto | 600 | 30 | 2.35s | 1.35× | Hard vertical climb, right-then-left spray |
| M4A1 Carbine | `ThirdPersonM4A1` | Auto | 760 | 30 | 1.95s | 1.40× | Fast, tight, predictable workhorse |
| SCAR-L | `ThirdPersonSCARL` | Burst (3) | 680 | 30 | 2.10s | 1.45× | Tight trio with a rising kick |
| Mini Uzi | `ThirdPersonMiniUzi` | Auto | 950 | 32 | 1.60s | 1.20× | Very fast, wild horizontal chatter |
| M1014 Shotgun | `ThirdPersonM1014` | Pump | 85 | 6 | 2.60s | 1.22× | 8-pellet cone, heavy kick, pump cycle |
| Intervention AWP | `ThirdPersonAWP` | Bolt | 45 | 5 | 3.00s | 4.20× scope | Pinpoint scoped, poor from the hip |
| M9 Sidearm | `ThirdPersonM9` | Semi | 430 | 15 | 1.45s | 1.20× | Light recoil, fast recovery, slide split |
| Desert Eagle | `ThirdPersonDesertEagle` | Semi | 220 | 7 | 1.80s | 1.30× | Seven rounds, sharp kick, long recovery |
| M249 SAW | `M249` | Auto | 750 | 45 | 3.30s | 1.30× | Long, heavy, sustained sprays |

Each weapon has its own recoil pattern, muzzle climb, ADS zoom, fire mode, reload time, hip/ADS spread, tracer colour, muzzle flash scale, screen shake, viewmodel pose and synthesized sound profile. All tuning is original to NIGHTFALL AIM LAB.

**Attribution (CC BY 4.0):** This work is based on "Weapons Pack Lowpoly Pro" (https://sketchfab.com/3d-models/weapons-pack-lowpoly-pro-094a428a5dc54bb1a7a06eabae6b7f87) by 00amza (https://sketchfab.com/00amza), licensed under CC BY 4.0. See `public/assets/weapons-pack/license.txt` and the in-game Armory credit line.

*Note:* the pack's nodes are named `ThirdPerson*` because that is how the original asset pack / Nightfall named them. In this game they are rendered **only** as first-person viewmodels, with procedural arms and gloves layered on top.

---

## The AI sensitivity maker

The lab runs four short first-person tests at the sensitivity you already use:

1. **Big Flick** (24s) — large left/right flicks to measure overshoot and undershoot.
2. **Precision Flicks** (26s) — mid/long-range flicks to a small target.
3. **Micro Flicks** (24s) — short close-range adjustments.
4. **Smooth Tracking** (18s) — follow a weaving orb; measures tracking error and time on target.

You enter the game you play most, your in-game sensitivity and (optionally) your mouse DPI. The model records overshoot (°), undershoot (°), correction time (ms), click time (ms), tracking error (°) and on-target %. Then:

- Overshoot > undershoot → recommend a slightly **lower** sensitivity (more control).
- Undershoot > overshoot or slow settle → recommend a slightly **higher** sensitivity (snappier snaps).
- Shaky tracking / low on-target % adds a small adjustment in the matching direction.
- Adjustments are clamped to −18%…+24% and ignored below ±2.5%, so it never throws a wild number at you.

```
factor        = 1 + delta
recommendedSens = testSens / factor
eDPI          = DPI × Nightfall sens
cm/360        = 360 / (0.022 × eDPI) × 2.54
gameSens      = Nightfall sens × 0.022 / gameYaw
```

The result screen shows the exact eDPI, cm/360, Nightfall sensitivity and in-game value, a reason in plain words, all six measured metrics, a **Too low · Best · Too high** slider with the recommended "best zone" highlighted, one-click **Apply to Nightfall**, and an equivalents table for other games when DPI is known.

**Yaw constants used** (estimates; in-game menus can differ slightly):

| Game | Yaw (degrees per count) |
| --- | --- |
| CS2 / Apex Legends / Nightfall | 0.022 |
| Valorant | 0.07 |
| Fortnite | 0.005555 |
| Overwatch 2 | 0.0066 |
| Rainbow Six Siege | 0.00572958 |

The math is shown inside the app in the "How the math works" panel and in the report footnotes. Applying a result changes only the Nightfall sensitivity; other-game numbers are for you to copy by hand.

---

## Controls

| Input | Action |
| --- | --- |
| Mouse | Look |
| Left mouse button | Fire |
| Right mouse button | Aim down sights (hold) / toggle on some setups |
| A / D | Strafe left / right |
| Space | Jump |
| Q / E | Lean left / right |
| R | Reload |
| Esc | Pause run / pause calibration / close dialogs |
| Touch | Left thumb pad moves, drag anywhere to look, on-screen Fire / ADS / Jump / Reload buttons appear in runs |

Keybinds for strafe, jump, lean and reload can be changed in **Settings → Controls**. Sensitivity uses Nightfall's yaw scale (0.022° per count); CS2/Apex eDPI = DPI × Nightfall sens.

### Settings tabs

- **Display & Aim** — FOV, Nightfall sensitivity, DPI, eDPI / cm-360 readout, UI scale, invert Y, reset.
- **Crosshair** — live preview, colour swatches, size, gap, thickness, dot, outline, reset.
- **Audio** — hit / miss / music volume sliders and a master mute.
- **Controls** — rebind strafe, jump, lean and reload; reset defaults.

---

## Running locally

```bash
npm install
npm run dev       # Vite dev server on http://localhost:3000
npm run build     # tsc -b && vite build  → dist/
npm run preview   # preview the production build
```

Requires Node 20+ and a WebGL2-capable browser. A mouse and keyboard are recommended; touch controls are available on phones.

### PWA icons

`scripts/gen-icons.mjs` generates all four PNG icons (`public/icons/icon-512.png`, `icon-192.png`, `icon-maskable-512.png`, `apple-touch-icon.png`) from the brand mark with zero browser dependency:

```bash
node scripts/gen-icons.mjs
```

### Deployment

`deploy.json` + `deploy/worker.js` describe a minimal static-asset worker for Freebuff Sites: it serves `dist/` through `env.ASSETS` and falls back to `/` on navigation 404s. Build first, then deploy `deploy.json`. Production is live at https://nightfall-aim-lab-vp03me.freebuff.site.

---

## Project structure

```
src/
  main.tsx                 React entry, font imports, production service-worker registration
  App.tsx                  App state machine: login → welcome → shell, runs, daily, warmup, calibration
  types.ts                 Shared types (modes, weapons, settings, saved data, results)
  data/
    modes.ts               36 modes, 7 categories, difficulties, par/grade/tier helpers
    weapons.ts             9 weapons (fire modes, rpm, recoil patterns, viewmodel poses, attribution)
  lib/
    sensitivity.ts         Presets, conversions, result model, slider zones
    storage.ts             localStorage schema/migration, XP-free rank tiers, daily challenge, warmup
    audio.ts               WebAudio synthesized gunshots, hits, misses, UI clicks, ambient music
  engine/
    RangeEngine.ts         Three.js game loop, shooting, targets, 36 mode rules, calibration, HUD
    range.ts               Procedural tactical training hall (floor, lanes, lights, signs, cover)
    targets.ts             Target factories: orbs, boards, sentries, plates, bots, boss, decoys
    viewmodel.ts           First-person rig: Baked Nightfall gun models, arms, gloves, ADS, recoil, reload
    pools.ts               Muzzle flash, tracers, particles, impact effects, camera fill lights
    helpers.ts             Shared math/angle helpers
  components/
    ui.tsx                 BrandMark, CrosshairView, Slider, Toggle, Sparkline, Ring
    Login.tsx              Login, Welcome, BootSplash
    Sidebar.tsx            Navigation, mobile drawer, mobile top bar
    Dashboard.tsx          Hero, quick stats, daily/sens/armory cards, quick start, history
    ModesView.tsx          Category tabs, search, mode grid, briefing sheet with per-mode settings
    ArmoryView.tsx         3D weapon preview, specs, recoil chart, attribution
    SensitivityLab.tsx     Setup page, live test overlay, between-tests, pause, full report
    DailyView.tsx          Daily operation, countdown, seven-day strip, history
    WarmupView.tsx         Three-step warmup routine
    ProgressView.tsx       Rank ladder, category ratings, trend graph, all personal bests
    SettingsModal.tsx      Display/aim, crosshair, audio, controls tabs
    GameScreen.tsx         In-run HUD, touch controls, pause menu, end-of-run summary
  styles/
    base.css, views.css, views-extra.css, game.css (imported by src/styles.css)
public/
  manifest.webmanifest, sw.js, icons/, assets/weapons-pack/ (Nightfall assets + licence)
deploy/
  worker.js                Static-asset worker for Freebuff Sites
deploy.json                Sites deploy manifest
scripts/gen-icons.mjs      Pure-Node PNG icon generator
```

The engine exposes a small `window.__nightfall` test hook (debug aim/shoot/advance/finish, forced sensitivity stepping, state getters) used for automated verification during development. It does not affect normal play.

---

## Verification and testing notes

- `npx tsc --noEmit` and `npm run build` pass; production bundle is ~1.1 MB JS (≈309 KB gzip) + ~160 KB CSS.
- A scripted bot drove **all 36 modes** through the engine hook (aim → shoot → advance per mode family, including boss weak points, tracking aim, counter-strafing, jumping, peeking boards, recoil burst windows and plate transfers). Every mode produced hits, score, a completed run and a summary with grade.
- Daily Op (beat the 4,370 target with 4,499), the three-step warmup chain, pause/resume, retry, settings open/close, and the full four-test calibration → report → apply flow (Nightfall sens 1.00 → 1.08 at 800 DPI → 861 eDPI, 48.3 cm/360) were exercised in a real browser.
- The live build was loaded in a browser over HTTPS: manifest 200, icons and GLTF assets 200, service worker **active and controlling** the page on reload, login → welcome → dashboard, and a live Static Flick run (3/3 hits, score 307, summary + PB) all worked with **zero console errors or warnings**.
- The full-screen cloud test browser uses software WebGL, so frame rate there is not representative of a normal PC with a GPU. Performance was not measured on dedicated hardware.

---

## Credits and licences

- **Weapons Pack Lowpoly Pro** by 00amza — CC BY 4.0 (https://sketchfab.com/3d-models/weapons-pack-lowpoly-pro-094a428a5dc54bb1a7a06eabae6b7f87). Reused via Operation Nightfall; full licence text in `public/assets/weapons-pack/license.txt`.
- **Operation Nightfall** by nyancat135 — source of the weapon pack and the tactical visual direction. Not modified.
- **Three.js** — MIT. **React**, **Vite** — MIT. **lucide-react** icons — ISC.
- **Barlow Condensed**, **Inter**, **JetBrains Mono** via Fontsource — SIL Open Font License 1.1.

The lab itself, its engine, mode rules, UI, sound synthesis, sensitivity model and artwork are original to this project. No network calls, accounts, analytics or backend are used; all progress stays in your browser.
