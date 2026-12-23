# SHADOW SURVIVAL — PHASE 13 STABILIZATION REPORT

**Date:** 2026-12-23  
**Project Root:** `C:\Users\ROSHAN\OneDrive\Desktop\game dev\SHADOW SURVIVAL`  
**Phase Focus:** P0/P1 Stabilization, Cursor-Targeted Automatic Shooting & Gameplay Reliability  
**Git Safety Baseline:** Initialized `.git` with `.gitignore` and baseline commit prior to edits  
**Verification Status:** **21/21 automated tests PASS** · **`vite build` EXIT 0 (`5.09s`)** · **7/7 live browser checks PASS (`0` console errors)**  
**Updated Realistic Project Completion Estimate:** **~88%** (all P0 and P1 defects resolved and verified; P2 polish backlog documented separately)

---

## 1. Executive Summary

Phase 13 resolved every verified **P0** and **P1** defect identified in `SHADOW_SURVIVAL_AUDIT_REPORT.md` without rewriting the game or altering its visual identity, maps, roster, or working features.

The headline fix replaced the previous proximity auto-aim system with true **cursor-targeted automatic fire**: in `AUTO` mode, the weapon always aims toward the mouse cursor and fires automatically **only** while the cursor hovers over an active, in-range enemy/boss with unobstructed line of sight. Moving the cursor off enemies stops fire immediately, and zombies approaching an idle cursor never trigger shots.

---

## 2. Summary of Every Defect Fixed

### P0 — Critical Shooting, HUD & Performance Fixes
1. **Cursor-targeted automatic shooting:** Replaced proximity `findAutoAimTarget()` with `findCursorTarget()` and `resolveShootingIntent()` requiring strict cursor hover (`entity.radius + 16` world units), weapon range, and unobstructed LOS (removed `bestOccluded` fallback).
2. **Stuck manual firing & mode-switch state leak:** Added `pointerupoutside` and `window.blur` handlers resetting `this.mouseDown = false`, cleared `this.mouseDown` inside `_toggleShootingMode()`, routed `KeyT` through `_toggleShootingMode()`, and cleaned up all listeners in `_cleanup()`.
3. **Weapon quick-slot `[1]–[5]` click-through:** Added `HUD.isPointOverControls(sx, sy)` and checked it in `GameScene.onPointerDown` so clicking slots or HUD buttons never fires a bullet.
4. **Duplicate top-right HUD callbacks (Mute double-toggle & Mode Badge race):** Added `.setScrollFactor(0)` directly to HUD interactive zones (`modeHit`, `muteBtn`, `pauseBtn`, weapon slots) and removed the duplicate manual screen-space hit-tests from `GameScene.onPointerDown`.
5. **Unreachable `'empty'` SFX:** Added throttled (`260 ms` UI cooldown / `120 ms` audio throttle) `'empty'` sound playback when `intent.wantsFire && !reloading && mag <= 0 && fireCooldownMs <= 0`.
6. **Per-frame `muteBtn.setIcon()` `Image` destroy/recreate:** Updated `createIconButton.setIcon()` in `MenuUI.js` to short-circuit when key/tint are unchanged and reuse the existing Phaser `Image` via `setTexture()`.

### P1 — Spawn, Save, Boss/Wave, Swept Collisions & Audio Fixes
7. **`SpawnManager._sampleZone()` `zone.r` bug:** Updated to check `zone.r` (fallback `zone.radius`) with area-uniform sampling (`Math.sqrt(Math.random()) * radius`).
8. **`SaveManager.completeMission()` infinite replay payout:** Now validates/deduplicates `completedMissions`, awards full `rewardCoins` **only on first clear**, and returns `{ completed, firstClear, reward }` (`reward: 0` on replay).
9. **Abandoning active run discards progress:** Added idempotent `GameScene.commitRunProgress()` (guarded by `this.runCommitted`), wired into `PauseScene` `MAIN MENU` and `RESTART` plus an explicit `"LEAVE CURRENT RUN?"` confirmation modal on `FULL SETTINGS`.
10. **Boss double-counting (`2 INFECTED LEFT`):** Fixed `WaveManager.getState().zombiesRemaining` as single source of truth and removed the duplicate `+ (bossNow?.active ? 1 : 0)` in `GameScene.js`.
11. **Boss summon tracking & wave clearing:** Added `isSummon` on `Zombie`, `activeSummons` + `onSummonSpawned()` / `onSummonKilled()` in `WaveManager`, capped active boss summons at `6`, clamped summon spawn points to world bounds, and cleared remaining boss summons cleanly on boss death.
12. **Boss HP difficulty scaling:** Applied `this.mapDef.difficultyMult` to boss HP scaling in `GameScene.js`.
13. **Swept bullet-vs-circle collision:** Added `segmentIntersectsCircle(x1, y1, x2, y2, cx, cy, r)` in `CollisionSystem.js`, updated both player bullets (vs zombies & boss, sorted by impact parameter `t`, piercing preserved) and enemy projectiles (vs player) with exact impact-point LOS checks so fast sniper rounds cannot tunnel through Runners or pierce walls.
14. **Canonical `AudioManager` SFX aliases, throttling & synth fallbacks:** Exported `resolveSfxKey()` and `getThrottleMs()`, canonicalized `SFX_THROTTLE_MS` (player hurt, pickups, buy, growl now throttled), passed canonical key to WAV buffers and `_playSynthFallback()`, and added distinct synth fallbacks for all 20 canonical keys in `SFX_LIST`.

---

## 3. Exact Files & Functions Changed

| File | Key Functions / Areas Changed |
|---|---|
| `.gitignore` *(new)* | Ignores `node_modules/`, `dist/`, `*.log`, `.DS_Store`, `Thumbs.db` |
| `src/systems/ZombieAISystem.js` | Added `findCursorTarget()`, `resolveShootingIntent()`; marked `findAutoAimTarget()` `@deprecated` |
| `src/systems/CollisionSystem.js` | Added `segmentIntersectsCircle()` |
| `src/systems/SpawnManager.js` | Updated `_sampleZone()` to read `zone.r` with area-uniform distribution |
| `src/systems/SaveManager.js` | Updated `completeMission()` (one-time first-clear reward + `{ completed, firstClear, reward }`) |
| `src/systems/WaveManager.js` | Added `activeSummons`, `onSummonSpawned()`, `onSummonKilled()`, `isSummon` handling, accurate `zombiesRemaining` |
| `src/systems/AudioManager.js` | Exported `resolveSfxKey()`, `getThrottleMs()`; canonicalized `SFX_THROTTLE_MS`, `playSfx()`, and all 20 `_playSynthFallback()` cases |
| `src/entities/Zombie.js` | Added `this.isSummon` reset in `spawn()` / `deactivate()` |
| `src/ui/MenuUI.js` | Reused `iconObj` & early-returned in `createIconButton.setIcon()`; set `scrollFactor(0)` on `hitZone` |
| `src/ui/HUD.js` | Set `scrollFactor(0)` on `modeHit` and quick-slot zones; added `isPointOverControls(sx, sy)` |
| `src/scenes/PauseScene.js` | Added `_saveActiveRunOnce()`, `_confirmFullSettings()`, `_exitToMenu()`, and commit on `_restartGame()` |
| `src/scenes/GameScene.js` | Replaced auto-aim with `resolveShootingIntent()`, added `pointerupoutside`/`blur` cleanup, removed duplicate top-right hit-tests, wired `commitRunProgress()`, boss `difficultyMult` & summon cap/cleanup, swept bullet collision, throttled `'empty'` SFX, fixed boss double-count |
| `tests/run-tests.mjs` | Preserved 9 existing tests + added **12 Phase 13 regression tests** (21 total) |

*(Multi-agent parallel execution: Agent A modified `ZombieAISystem.js`, `CollisionSystem.js`, `SpawnManager.js`; Agent B modified `SaveManager.js`, `WaveManager.js`, `AudioManager.js`; Lead Orchestrator modified `MenuUI.js`, `HUD.js`, `Zombie.js`, `PauseScene.js`, `GameScene.js`, `tests/run-tests.mjs`, and ran all tests/builds/QA.)*

---

## 4. Before / After Cursor-Targeted Shooting Behavior

| Situation | Before (Phase 12) | After (Phase 13 — Verified) |
|---|---|---|
| Cursor over valid enemy, no click (`AUTO`) | Fired at **nearest** zombie to player | **Fires** at cursor-hovered enemy (green lock ring) |
| Cursor away from enemies (`AUTO`) | **Fired continuously** at nearest enemy | **Does not fire** (`12 / ∞` held steady over 3 s) |
| Zombie approaches, cursor idle (`AUTO`) | **Snapped & fired automatically** | **Does not fire** |
| Enemy behind solid wall (`AUTO`) | Locked via `bestOccluded` & shot wall | **Does not fire** (strict LOS required) |
| Cursor leaves enemy (`AUTO`) | Stayed locked | **Stops firing immediately** |
| Clicking `[1]–[5]` slot (`MANUAL`) | Fired bullet first, then switched | **Switches only; zero bullet fired** |
| Releasing LMB outside canvas (`MANUAL`) | Stayed stuck firing | **Stops cleanly** (`pointerupoutside` + `blur`) |
| Clicking `MUTE` / `MANUAL` HUD badge | Double-toggled on `pointerdown` + `pointerup` | **Single clean toggle per click** |

---

## 5. Test Results & Production Build

- **`npm run test:core` (`tests/run-tests.mjs`):** **21 / 21 PASS (Exit 0)**
  - All 9 existing core tests preserved and passing.
  - 7 shooting-matrix & cursor-targeting tests (hover fire, away silence, LMB held, idle approach, empty/reload, occluded/out-of-range/dead, boss lock & overlapping target tie-break).
  - 5 P1 regression tests (`SpawnManager` `zone.r` distribution, `completeMission` first-clear vs replay vs invalid, `WaveManager` boss + summon count without double-counting, swept `segmentIntersectsCircle`, `AudioManager` alias resolution & canonical throttling).
- **`npm run build` (`vite build`):** **PASS (Exit 0, `5.09s`)**
  - `dist/index.html` `1.20 kB` (`0.60 kB` gzip)
  - `dist/bundle/index-DNxb6cPB.css` `0.96 kB` (`0.51 kB` gzip)
  - `dist/bundle/index-D1MykGXG.js` `189.63 kB` (`54.40 kB` gzip)
  - `dist/bundle/phaser-Czz4FBZH.js` `1,481.77 kB` (`339.84 kB` gzip)

---

## 6. Live Browser Verification (`http://127.0.0.1:4175`)

**Result: 7 / 7 PASS · `0` console errors**

1. **Main Menu (`1280×720`):** PASS — clean load, `0` console errors, starting stats `KILLS = 0`, `COINS = 120`.
2. **Start SURVIVAL (`CITY`):** PASS — `WAVE 01`, `10 INFECTED LEFT`, `HP 100/100`, `12 / ∞`.
3. **Top-Right HUD Single-Click (`MANUAL/AUTO` & `MUTE`):** PASS — `MANUAL` toggled cleanly once to `AUTO` (`"AUTO-FIRE: ON / HOVER ENEMY TO FIRE"`); `MUTE` switched to red sound-off and stayed muted after `300 ms`, then toggled back cleanly.
4. **Cursor-Targeted `AUTO` Shooting:** PASS — idle cursor on empty ground (`~3000 ms`) with zombies spawning held ammo at `12 / ∞`; hovering zombie without clicking locked green ring and auto-fired (`11 → 10 → 7`, killing zombie `10 → 9 INFECTED LEFT`, `KILLS = 1`, `COINS = 10`); moving cursor away stopped fire immediately (`7 / ∞`).
5. **Quick-Slot Click-Through & `MANUAL` Mode:** PASS — clicking `[1]` kept ammo at `12 / ∞`; moving cursor without click kept `12 / ∞`; left-clicking empty ground decremented `12 → 11 → 10 / ∞`.
6. **Pause & Run-Stat Preservation:** PASS — `PAUSE → FULL SETTINGS` showed `"LEAVE CURRENT RUN?"` (`CANCEL` / `END & OPEN`); `CANCEL` returned to `PAUSED`; `MAIN MENU` saved earned run stats (`KILLS 1 → 2`, `COINS 130 → 140`).
7. **Mobile Portrait (`390×844`):** PASS — clean canvas resize & layout, `0` console errors.

*(Note: Physical mobile device touch testing and quantitative FPS profiling were not performed in this environment.)*

---

## 7. Known Remaining Issues & P2 Backlog (Intentionally Deferred)

1. Implement `gameScene.applySettings()` so Pause Quick Settings updates `reducedEffects` / mode live while paused (currently updates cleanly on resume).
2. Wire or remove unused `settings.aimSensitivity` and weapon `autoFire` flag.
3. Replace `obs_crate` → `prop_building` and `obs_log` → `prop_barricade` aliases with dedicated crate & fallen-log SVGs; remove doubled shadows.
4. Implement the **Plague Lord** spore pool hazard described in `config.js:285`; match boss telegraph lengths to actual charge distances; add expanding shockwave ring + LOS check.
5. Destroy `maskGfx` on resize/shutdown and prevent clicks on scrolled items behind header/tabs in `CampaignScene`, `ShopScene`, and `AchievementsScene`.
6. Fix `VirtualJoystick` `pointercancel`/`gameout` handling & destroyed-button timer guard.
7. Fix `Zombie` knockback integration order (resolve obstacle bounds after knockback) and `toxic` `strafeDir` wall flip.
8. Add brief `*_death` / `boss_*_death` animations instead of immediate sprite hide.
9. Honor `reducedEffects` for flickering map lights (`MapManager.js:216-224`); cancel previous `HUD.showBanner()` timer on rapid updates.
10. Switch `Projectile` from per-frame `Graphics` redraws to preloaded `proj_bullet` / `proj_toxic` sprites and dirty-check `HUD.update()` panels.
11. Note on HUD quick-mute: still toggles both `musicEnabled` and `sfxEnabled` together (separate Music/SFX toggles remain independent in Settings & Pause Quick Settings).
12. Environment note: `powershell` is missing from `%PATH%`, so CLI commands ran via `run_workflow` (Python 3.14 + Node v24.13.1).

---

## 8. Recommended Next Phase

**Phase 14 — Visual Polish, Boss Fidelity & Performance Pass:** tackle the P2 backlog above (dedicated crate/log SVGs, Plague Lord spore pool & accurate boss telegraphs, `Projectile` sprite rendering, `maskGfx` cleanup, `VirtualJoystick` `pointercancel`, death animations), plus optional free static deployment (GitHub Pages / Firebase Hosting Spark plan).
