# SHADOW SURVIVAL — MOBILE CONTROL CORRECTION & HD UI QUALITY
## Implementation Report

**Project:** SHADOW SURVIVAL (Phaser `3.90.0`, Vite `6.4.6`, JavaScript ES Modules, LocalStorage, PWA, GitHub Pages)  
**Baseline Commit:** `fb6055a` (`Phase 18: Survivor classes, wave director, boss enrage, audit fixes & README`)  
**Git Status:** Changes kept **uncommitted** in the working tree as requested (no commit, push, or deploy performed).

---

## 1. Root Cause of the Mobile AUTO Mode Issue

Tracing `Right joystick input → TwinStickInput.js → VirtualJoystick.js → GameScene.js → ZombieAISystem.resolveShootingIntent() → WeaponSystem`:

1. **`src/systems/ZombieAISystem.js` (`resolveShootingIntent()`):** Whenever `twinStick && twinStick.active` was true, the function returned unconditionally using `wantsFire = Boolean(twinStick.hasAim && twinStick.firing)`, **completely ignoring `shootingMode`**. As a result, Mobile `AUTO` and Mobile `MANUAL` ran the exact same outer-ring firing logic.
2. **`src/ui/VirtualJoystick.js` (`setFireButtonMode()`):** Stored `this.isAutoMode`, but never updated `_drawRightStick()` or displayed any mode-specific visual state/lock indicator.
3. **`src/scenes/GameScene.js` (`_toggleShootingMode()` / `update()`):** Never cleared `autoTarget` / `autoLocked` on mode change, and always showed desktop banner wording (`HOVER ENEMY TO FIRE` / `CLICK / HOLD TO FIRE`) even on mobile twin-stick viewports.

---

## 2. Exact Files Added & Modified

**Added:**
- `src/utils/displayDpi.js` (pure DPR sizing math + central Phaser 3.90.0 high-DPI Text resolution & WebGL/Canvas2D backing-buffer synchronizer)
- `PHASE_MOBILE_CONTROLS_HD_UI_IMPLEMENTATION_REPORT.md`

**Modified (`18` files):**
- `src/main.js` — wired `installTextDprDefault` and `installHighDpiCanvas(game, 2)`
- `src/systems/ZombieAISystem.js` — added `findDirectionalTarget()` and separated Mobile `AUTO` vs Mobile `MANUAL` inside `resolveShootingIntent()`
- `src/ui/VirtualJoystick.js` — added `autoLocked` state, `setAutoLocked()`, immediate redraw on `setFireButtonMode()`, clear on `resetAll()`, and distinct emerald/cyan `AUTO` / `AUTO AIM` / `AUTO FIRE` visuals vs crimson `MANUAL` outer ring
- `src/scenes/GameScene.js` — synced `joystick.setAutoLocked()`, cleared `autoTarget`/`autoLocked` across mode switch/pause/resume/resize, added mobile-specific mode banner wording, drew emerald/cyan AUTO sightline + aligned-target lock ring
- `src/systems/CharacterAbilities.js` — added `getAbilityHintPrefix(isTouch)` (`'TAP:'` on touch, `'[SPACE]'` on desktop)
- `src/scenes/SurvivorCustomizationScene.js` — replaced hardcoded `[SPACE]` with `getAbilityHintPrefix(isTouchDevice())`, increased `short-landscape` `actionH` (`74`/`80`), bumped readability sizes (`10px`–`12px`), contrast (`#E2E8F0`), and line spacing (`2`/`3`) on ability/gear cards, preview captions, and item tags
- `src/scenes/MainMenuScene.js` — bumped eyebrow/sublabel/awards/stats labels to `10px`–`11px` and brightened secondary text to `#E2E8F0` / `#cbd5e1`
- `src/ui/HUD.js` — bumped `tierText`, `waveSubText`, `reloadLabel`, and ability badge secondary labels to `10px`+ and brightened contrast to `#E2E8F0` / `#cbd5e1`
- `src/scenes/ShopScene.js` — bumped weapon row badges, `HP`, survivor upgrade labels, lock notice, level text, and summary sublabel to `10px` and brightened contrast
- `src/scenes/GameOverScene.js` — brightened subtitle, stat labels, and awards body to `#E2E8F0` and bumped awards body floor to `10px`
- `src/scenes/PauseScene.js` — brightened subtitle and `QUICK SETTINGS` heading to `#E2E8F0` / `#cbd5e1`
- `src/scenes/AchievementsScene.js` — bumped totals strip labels to `10px` and brightened contrast to `#E2E8F0`
- `src/scenes/ControlCustomizerScene.js` — bumped control sub-label & weapon area reference label to `10px` and brightened weapon area label to `#cbd5e1`
- `src/scenes/SettingsScene.js` — brightened `SHOOTING MODE` heading to `#cbd5e1` and bumped Reduced VFX sublabel to `10px`
- `public/sw.js` — bumped `CACHE_VERSION` to `'shadow-survival-v18-2'`
- `tests/run-tests.mjs` — added 3 regression test suites (**64 / 64 passing**)
- `README.md`, `PROJECT_STATUS.md` — documented updated mobile AUTO vs MANUAL controls and status

---

## 3. Old vs New Mobile AUTO Behaviour

| Aspect | Old (Defective) | New |
|---|---|---|
| Trigger | Required pushing right stick past outer `0.62` threshold (identical to MANUAL) | Right stick aims; fires automatically when aim direction aligns with a visible valid enemy — **even in the inner zone** |
| Targeting | None (ignored `shootingMode`) | `findDirectionalTarget()` checks forward-facing angular cone (`0.22 rad` / `~12.6°` half-angle + enemy angular radius) with strict `hasLineOfSight()` |
| Enemy behind / off-angle / walled | Fired blindly if in outer ring | Does **not** fire; never snaps to nearest enemy or proximity-targets |
| Aim ownership | Right stick angle | Exact right stick `aimAngle` preserved (no silent snapping) |
| Release / unalign / reload / empty | Stopped on release | Stops immediately on unalign, release, reload, or empty mag |
| Visual indicator | Harsh crimson outer ring & `AIM / FIRE` | Emerald/cyan guide ring, `AUTO` / `AUTO AIM` / `AUTO FIRE` badge, directional sightline & lock ring on aligned target |

---

## 4. Old vs New Mobile MANUAL Behaviour

- **Unchanged core contract, cleaner separation:**
  - Inner zone (`deadZone < mag < fireThreshold`): aim only, zero shots, zero target lock.
  - Outer zone (`mag >= fireThreshold`): continuous directional firing strictly along joystick direction (no auto-snap).
  - Returning to inner zone or releasing joystick stops firing immediately.
  - Crimson outer-ring threshold visual and `AIM / FIRE` / `AIM` / `FIRE` badge preserved.
- Switching between `AUTO` and `MANUAL` immediately clears `mouseDown`, `autoTarget`, and `autoLocked`, forces `_drawRightStick(true)`, and updates banner guidance without leaving stale fire state.

---

## 5. Desktop Compatibility Verification

- When `twinStick` is `null` or `twinStick.active === false`, `resolveShootingIntent()` runs the exact existing desktop path:
  - **Desktop AUTO:** cursor-targeted only (`findCursorTarget`); hovering empty ground aligned toward an enemy does **not** fire.
  - **Desktop MANUAL:** cursor aims, left mouse button / `firePressed` fires.
  - **Zero proximity-based auto-fire.**
  - WASD, `1`–`5`, `R`, `SPACE`/`E`, `T`, pause/resume, and mouse wheel remain intact.

---

## 6. High-DPI Rendering Implementation & Chosen DPR Cap

Inspecting the installed **Phaser 3.90.0** source revealed two concrete causes of Android softness:
1. `config.resolution` was removed in Phaser 3.50+, and `ScaleManager.RESIZE` sets `canvas.width = innerWidth` (`1×` CSS pixels).
2. `Text.js` forces `style.resolution = 1` when unset (`0`), stretching `1×` text bitmaps up `2×–3×` on Android displays.

Implemented in **`src/utils/displayDpi.js`**:
- **Chosen DPR cap:** **`DEFAULT_MAX_DPR = 2`** (`getEffectiveDpr(rawDpr, 2)` clamps to `[1, 2]`), delivering sharp Retina/Android rendering without excessive GPU fill-rate or VRAM overhead on `3×–4×` phones.
- **Centralized Text resolution:** `installTextDprDefault(Phaser, getDpr)` wraps `GameObjectFactory.prototype.text` once so every text object without an explicit `resolution` renders crisply at the effective DPR — no per-object `resolution` spam across scenes.
- **Backing canvas sync without layout drift:** `installHighDpiCanvas(game, 2)` keeps `Phaser.Scale.RESIZE` logical dimensions in CSS pixels (preserving all 12 scenes' layout coordinates, `CameraZoomController`, `uiCamera`, and pointer/touch coordinates via `displayScale = (1, 1)`), while sizing `canvas.width`/`canvas.height` to `round(cssW * dpr)` × `round(cssH * dpr)` and mapping WebGL's default framebuffer projection back to CSS space (plus scaling `pushScissor` for default-framebuffer cameras). Includes a Canvas2D fallback transform.
- **Flicker avoidance & transitions:** Caches previous `(dpr, cssW, cssH, canvasW, canvasH)` and only reallocates when dimensions or DPR genuinely change; debounces `orientationchange` and `fullscreenchange` (`90ms`), watches `matchMedia('(resolution: ...dppx)')`, and refreshes live Text objects only when DPR changes.
- **Smooth rendering preserved:** Kept `antialias: true`, `pixelArt: false`, `powerPreference: 'high-performance'`.

---

## 7. UI Typography & Contrast Improvements

- Eliminated `8px`–`9px` phone-landscape text across active UI screens, establishing a **`10px` minimum** for secondary labels/counters/captions (`10px`–`12px` for Survivor ability descriptions).
- Brightened dim secondary grays (`#6c757d`, `#868e96`, `#adb5bd`, `#ced4da`, `mutedHex`) to high-contrast off-white **`#E2E8F0`** / **`#cbd5e1`**.
- **Survivor Customization ability card:** Upgraded to `10px`/`11px`/`12px` with `#E2E8F0`, increased `lineSpacing` (`2`/`3`), slightly taller short-landscape `actionH` (`74`/`80`), and replaced misleading desktop **`[SPACE]`** hints with **`TAP:`** on touch devices (`getAbilityHintPrefix(isTouchDevice())`).

---

## 8. Screens & Components Updated

`MainMenuScene`, `SurvivorCustomizationScene`, `ShopScene`, `GameOverScene`, `PauseScene`, `AchievementsScene`, `ControlCustomizerScene`, `SettingsScene`, `HUD`, and `VirtualJoystick`.

---

## 9. HTML/CSS Overlay Decision & Justification

**Decision: No HTML/CSS overlay migration performed.**  
Per specification, Phaser's central high-DPI rendering (`canvas` backing buffer at `dpr <= 2` + `Text` resolution at `dpr <= 2`) and typography/contrast improvements were implemented first. Because Phaser 3.90.0's true root cause of softness (`1×` canvas + `1×` Text offscreen rasterization) is now solved cleanly in `displayDpi.js` without competing UI state, pointer interception, or PWA layering issues, no HTML/CSS overlay was introduced. If physical Android testing shows any specific text-heavy panel still below acceptable sharpness, `SurvivorCustomizationScene`'s ability card is the only recommended candidate for a targeted overlay in a follow-up.

---

## 10. Regression Tests Added & Results

Command: `npm.cmd run test:core` (exit code **`0`**)  
Result: **`ALL 64 CORE, PHASE 13, 14, 14.1, 15, 16, 17 & 18 REGRESSION TESTS PASSED.`**

Added 3 new test suites in `tests/run-tests.mjs`:
1. **`Mobile AUTO fires automatically when right stick aligns with valid enemy (even in inner zone)`** — aligned inner zone fires & keeps exact stick angle, unaligned/behind/outside-cone/occluded/no-enemy/released do not fire, reload & empty ammo block `canAttemptFire`.
2. **`Mobile MANUAL & mode switching keep AUTO/MANUAL strictly separated and desktop intact`** — MANUAL inner aim-only, MANUAL outer directional fire, switching `MANUAL -> AUTO` and `AUTO -> MANUAL` clears firing state immediately, desktop AUTO remains strictly cursor-targeted.
3. **`High-DPI scaling helper caps DPR at 2 and mobile ability hints omit [SPACE]`** — `getEffectiveDpr` clamping, `computeDpiSizing(844, 390, 2.75, 2)`, `getAbilityHintPrefix`, plus source wiring checks across `main.js`, `SurvivorCustomizationScene.js`, and `VirtualJoystick.js`.

---

## 11. Production Build Result & Bundle Info

Command: `npm.cmd run build` (exit code **`0`**, `built in 5.34s`, `56` modules transformed)

```text
dist/index.html                    1.76 kB │ gzip:   0.75 kB
dist/bundle/index-CQcrGxfm.css     3.97 kB │ gzip:   1.38 kB
dist/bundle/index-CxxggTxB.js    405.47 kB │ gzip: 117.50 kB
dist/bundle/phaser-Czz4FBZH.js 1,481.77 kB │ gzip: 339.84 kB
```

- `dist/sw.js` verified: `const CACHE_VERSION = 'shadow-survival-v18-2';`
- All `dist/index.html` asset refs verified present (`MISSING INDEX REFS: []`).
- `git diff --check`: exit code **`0`**.
- LocalStorage save formats (`shadow_survival_save_v1`, `shadow_survival_cosmetics_v1`, `shadow_survival_mobile_controls_v1`): **unchanged**.

---

## 12. Known Limitations

- **Live browser QA and physical Android testing were NOT executed** in this automated turn.
- On WebGL devices with `devicePixelRatio > 2`, backing resolution is intentionally capped at `2×` to protect frame rate and memory.
- WebGL high-DPI projection/scissor mapping is verified via source inspection of Phaser 3.90.0's `WebGLRenderer`; real GPU verification across WebView/Chrome versions (including `GeometryMask` scrolling lists in `AchievementsScene`) is essential before releasing.

---

## 13. Manual Android Testing Checklist

1. **Mobile AUTO:** Aim inner right stick directly at a walker/boss — fires automatically without pushing to the outer ring; aim away or behind wall — stops immediately; aim at empty ground — stops; release stick — stops.
2. **Mobile MANUAL:** Aim inner stick at a zombie — does NOT fire; push to outer crimson ring — fires continuously along stick direction; slide back to inner ring — stops immediately.
3. **Mode switching mid-combat:** Toggle AUTO ↔ MANUAL while holding the right stick; confirm immediate badge/ring shift (emerald/cyan ↔ amber/crimson) and zero stuck fire state.
4. **Multitouch & lifecycle:** Move with left stick while aiming/firing with right stick; cancel touch, pause/resume, switch app tabs, rotate, and confirm zero stuck movement or firing.
5. **Visual sharpness (DPR=2):** Compare Main Menu, Survivor Customization ability card, Armory, Pause, Game Over, Settings, Achievements, and HUD text/borders on Android Chrome and installed PWA (`shadow-survival-v18-2`).
6. **Touch hints:** Confirm `SurvivorCustomizationScene` displays `TAP: <ABILITY>` on Android (no `[SPACE]`) and `[SPACE] <ABILITY>` on desktop.
7. **Scroll masks & zoom:** Verify `AchievementsScene` scrolling mask clips accurately at `dpr = 2`, and `SCOPE` `1×`–`4×` zoom leaves HUD/joysticks crisp and screen-pinned with exact touch hit coordinates.

---

## 14. Remaining Risks

- **Phaser WebGL `GeometryMask` / `pushScissor` on specific mobile GPUs:** If any scrolled list (`AchievementsScene`) or resized viewport exhibits mask offset on a real Android device, inspect `patchedPushScissor` interaction with `GeometryMask` in `src/utils/displayDpi.js` first.
- **Aim tolerance tuning (`0.22 rad`):** Playtest across Shotgun, Rifle, and Sniper at `1×`–`4×` zoom; adjust `DEFAULT_MOBILE_AIM_TOLERANCE_RAD` in `src/systems/ZombieAISystem.js` if Mobile AUTO feels slightly too strict or too generous with thumbs.
