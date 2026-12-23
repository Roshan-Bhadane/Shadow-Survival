# SHADOW SURVIVAL — PHASE 14 FINAL TECHNICAL AUDIT

**Audit Type:** Strictly Read-Only Technical, Mobile Controls, Compatibility & Security Audit  
**Project Root:** `[Local project root]`  
**Audit Date:** 2026-12-23  
**Phase 13 Baseline Commit:** `5a06cb1` (`main`)  
**Source Modifications / Git Commits Made:** **NONE** (only this report file created)  
**Final Verdict:** **READY AFTER MINOR FIXES**

---

## 1. Executive Summary

Phase 14 cleanly introduced a modular, zero-dependency twin-stick input engine (`src/systems/TwinStickInput.js`), dual virtual joysticks (`src/ui/VirtualJoystick.js`), safe-area CSS scaffolding (`index.html`, `src/styles/main.css`), responsive 3-mode HUD (`src/ui/HUD.js`), and 10 new automated mobile input tests — bringing the suite to **31/31 passing** with a clean production build (`vite build`, exit `0`, `5.63s`, `78` files in `dist/`).

Desktop mouse/keyboard behavior — including **cursor-targeted `AUTO` shooting** with strict LOS and click-and-hold `MANUAL` shooting — and single-pipeline **5-weapon routing** are structurally intact (`VERIFIED IN SOURCE` / `VERIFIED BY AUTOMATED TEST`).

However, this read-only audit confirmed **2 blocking mobile layout/input bugs** and **1 safe-area bug** that should be fixed before committing or publishing Phase 14:

1. **Portrait `SWAP` button overlaps `HUD` weapon card** at `360×800` and `390×844` — its center falls inside `_blBounds`, so `isBlockedPoint` swallows upper-left & center taps (`VERIFIED IN SOURCE`).
2. **`SettingsScene` overflows and self-overlaps in mobile landscape (`844×390` & `915×412`)** — `RESET ALL PROGRESS` draws directly on top of `MANUAL AIM`/`AUTO FIRE`, and `AIM SENSITIVITY` / `REDUCED VISUAL EFFECTS` clip off-screen (`VERIFIED IN SOURCE`).
3. **`VirtualJoystick.getSafeAreaInsets()` does not resolve raw `env(...)` CSS strings** — returns `0` on browsers reporting uncomputed `env(...)` strings, unlike `HUD._readSafeInsets()` (`VERIFIED IN SOURCE`).

*(Honesty note: Live browser verification was interrupted earlier by user takeover after fixing the `isCompactViewport` import crash; therefore all viewport checks below are labeled accurately as `VERIFIED IN SOURCE`, `VERIFIED BY AUTOMATED TEST`, `NOT VERIFIED`, or `REQUIRES PHYSICAL DEVICE TESTING`.)*

---

## 2. Project and Git Baseline

| Item | Verified Value | Classification |
|---|---|---|
| Branch | `main` | `VERIFIED IN SOURCE` |
| HEAD Commit | `5a06cb1 Phase 13: P0/P1 stabilization and cursor-targeted shooting` | `VERIFIED IN SOURCE` |
| Earlier Commit | `ea4706a Baseline commit before Phase 13 P0/P1 stabilization` | `VERIFIED IN SOURCE` |
| Tech Stack | Phaser `3.90.0`, Vite `6.4.6`, ES Modules, Node `v24.13.1`, LocalStorage | `VERIFIED BY AUTOMATED TEST` |
| `.gitignore` | Ignores `node_modules/`, `dist/`, `*.log`, `.DS_Store`, `Thumbs.db` | `VERIFIED IN SOURCE` |
| Uncommitted Modified Files (9) | `index.html`, `src/scenes/GameScene.js`, `src/scenes/MainMenuScene.js`, `src/styles/main.css`, `src/systems/ZombieAISystem.js`, `src/ui/HUD.js`, `src/ui/MenuUI.js`, `src/ui/VirtualJoystick.js`, `tests/run-tests.mjs` | `VERIFIED IN SOURCE` |
| Untracked Files (1) | `src/systems/TwinStickInput.js` (plus this audit report after creation) | `VERIFIED IN SOURCE` |
| Unrelated Changes | None detected (`9 files changed, 1508 insertions(+), 372 deletions(-)`) | `VERIFIED IN SOURCE` |

---

## 3. Phase 13 vs Phase 14 Changes

| File | Delta | Summary of Phase 14 Changes |
|---|---|---|
| `src/systems/TwinStickInput.js` *(new)* | `+360` lines | Pure ES twin-stick vector math, deadzone, fire threshold & multitouch controller |
| `src/ui/VirtualJoystick.js` | Modified | Replaced single stick + FIRE button with dual `MOVE` + `AIM/FIRE` sticks, dirty-state rendering, `RLD`/`SWAP` buttons, full interruption listeners |
| `src/ui/HUD.js` | Modified | Split `resize()` into `touch-landscape`, `touch-portrait`, `desktop`; safe-area DOM probe; dismissible rotate tip; dirty-checks; `showBanner` timer cancel |
| `src/ui/MenuUI.js` | `1` line | `isCompactViewport` now includes `|| height < 520` for phone landscape |
| `src/systems/ZombieAISystem.js` | `+19` lines | Added optional `twinStick` branch to `resolveShootingIntent()` |
| `src/scenes/GameScene.js` | `+38` lines | Wired `VirtualJoystick` (`isBlockedPoint`), twin-stick laser sightline, `resetAll()` on pause/end/blur/resize |
| `src/scenes/MainMenuScene.js` | `252` lines | Added 2-row compact layout branch for `shortLandscape` (`width > height && height < 520`) |
| `index.html` | `+7` lines | Added mobile viewport/meta polish (`minimum-scale=1.0`, `color-scheme`, `format-detection`, etc.) |
| `src/styles/main.css` | `+20` lines | Added `--sat/--sar/--sab/--sal` `env(safe-area-inset-*)`, `100dvh`, `-webkit-touch-callout: none`, `overscroll-behavior-y: none` |
| `tests/run-tests.mjs` | `+186` lines | Added 10 Phase 14 mobile twin-stick regression tests (total **31**) |

---

## 4. Twin-Stick Input Architecture

- **Pure separation (`VERIFIED IN SOURCE`):** `src/systems/TwinStickInput.js` has zero Phaser imports (imports only `clamp` from `../utils/math.js`), enabling direct Node.js unit testing.
- **Configuration (`TwinStickInput.js:4-9`):** `DEFAULT_STICK_CONFIG = { leftMaxRadius: 48, rightMaxRadius: 54, deadZone: 0.14, fireThreshold: 0.62 }`. Compact override (`width < 520`) in `VirtualJoystick.js:550-554`: `leftMaxRadius = 42`, `rightMaxRadius = 46`, `thumbRadius = 18`.
- **Integration (`GameScene.js:611-640`):** Single `resolveShootingIntent()` pathway handles mobile twin-stick, desktop cursor-targeted `AUTO`, and desktop `MANUAL`. No duplicated weapon logic.
- **Vestigial/unused APIs (`POTENTIAL ISSUE`):** `isConsumingPointer`, `isPointOverControls`, `isFirePressed`, `isAimActive`, and `firePressed` parameter are unused in audited files; `setFireButtonMode(isAuto)` is a vestigial name that currently causes the right-stick idle pill to show misleading `'AUTO'` text (`VirtualJoystick.js:352`).

---

## 5. Left Joystick — Movement

- **All directions & diagonal normalization:** Uses `Math.hypot(safeDx, safeDy)` with `Math.min(dist, maxRadius)` and `cos(angle)/sin(angle)` (`TwinStickInput.js:50-55`). Circular clamping ensures diagonal magnitude never exceeds `1.0`. (`VERIFIED IN SOURCE`, `VERIFIED BY AUTOMATED TEST`)
- **Deadzone & smooth ramp:** `rawMag <= 0.14` returns `{ x: 0, y: 0, magnitude: 0, active: false }`; values above `0.14` rescale smoothly `[0.14, 1] -> [0, 1]` (`TwinStickInput.js:41-78`). (`VERIFIED IN SOURCE`, `VERIFIED BY AUTOMATED TEST`)
- **Release stop:** `onPointerUp`/`onPointerCancel` clear `leftPointerId = null` and reset to idle immediately. (`VERIFIED BY AUTOMATED TEST`)
- **WASD coexistence (`GameScene.js:581-592`):** Joystick vector replaces WASD when `hypot > 0.08` (never sums past `1.0`). Minor double-deadzone between raw `0.14–0.209`. (`VERIFIED IN SOURCE`)

---

## 6. Right Joystick — Aim and Fire

- **Threshold units (`TwinStickInput.js:100-129`):** Raw fraction of `rightMaxRadius`:
  - `<= 0.14` (`<= 7.56px` at `r=54`; `<= 6.44px` at `r=46`): `zone: 'idle'`, `hasAim: false`, `firing: false`.
  - `0.14 < mag < 0.62` (`7.56–33.48px` at `r=54`; `6.44–28.52px` at `r=46`): **INNER ZONE** `zone: 'aim'`, `hasAim: true`, `firing: false` (zero bullets, zero ammo, zero SFX).
  - `>= 0.62` (`>= 33.48px` at `r=54`; `>= 28.52px` at `r=46`): **OUTER ZONE** `zone: 'fire'`, `hasAim: true`, `firing: true` (continuous fire respecting `fireRateMs`, ammo, reload).
- **Return inside threshold / release:** Recomputed fresh on every `pointermove` with no latch/hysteresis; returning below `0.62` immediately sets `firing: false` while continuing to aim; releasing clears `rightPointerId` and stops fire immediately while preserving `lastAimAngle`. (`VERIFIED IN SOURCE`, `VERIFIED BY AUTOMATED TEST`)
- **No proximity auto-aim:** `resolveShootingIntent()` returns `target: null` in twin-stick mode (`ZombieAISystem.js:340-345`). (`VERIFIED IN SOURCE`, `VERIFIED BY AUTOMATED TEST`)
- **Fire-zone visual feedback:** Outer ring lights crimson (`0xff4d4d`) with glow halo, directional chevron rotates, and laser sightline switches from amber (`0.32` alpha) to crimson (`0.55` alpha). (`VERIFIED IN SOURCE`; visual appearance `NOT VERIFIED` in live browser yet)

---

## 7. Multitouch and Pointer Lifecycle

- **Independent pointer IDs:** `leftPointerId` and `rightPointerId` tracked separately; same pointer ID cannot own both sticks; releasing/cancelling one stick leaves the other untouched (`TwinStickInput.js:211-232, 300-320`). (`VERIFIED BY AUTOMATED TEST`)
- **Max pointers:** `src/main.js:31` configures `activePointers: 3` (left stick + right stick + 1 action/HUD tap). (`VERIFIED IN SOURCE`)
- **Event bindings & cleanup (`VirtualJoystick.js:474-488, 671-685`):** Binds & removes 1:1 on `destroy()`: `scene.input` (`pointerdown`, `pointermove`, `pointerup`, `pointerupoutside`, `pointercancel`, `gameout`), `window.blur`, `document.visibilitychange`. Zero listener leaks found. (`VERIFIED IN SOURCE`)
- **Lifecycle resets:** `GameScene` calls `joystick.resetAll()` on `openPause()` (`L294`), `_endRun()` (`L504`), `onResize()` (`L156-157`), `onWindowBlur()` (`L214`), and `VirtualJoystick.setVisible(false)` (`L500-502`). (`VERIFIED IN SOURCE`)
- **`RLD` / `SWAP` buttons:** Handled before stick assignment with `_btnPointerIds` guard and cancelled/guarded `120ms` `delayedCall` timers — tapping does not interrupt held sticks. (`VERIFIED IN SOURCE`)
- **Minor issue:** `resetAll()` does not clear `reloadQueued`/`switchQueued` or `_btnTimers` (`VirtualJoystick.js:509-516`), and `swapBtn` plays no click SFX (`GameScene.js:600-602`). (`POTENTIAL ISSUE`)
- **Wide fixed-origin capture:** `x >= 0.52w && y >= 0.40h` (right) / `x < 0.48w && y >= 0.40h` (left) with fixed stick origins means tapping far away in the lower-right fires immediately on touch-down (`TwinStickInput.js:218-221`). (`POTENTIAL ISSUE`)

---

## 8. Desktop Regression Compatibility

- **Desktop `1280×720` / `1920×1080`:** `isCompactViewport` returns `false`, `VirtualJoystick` stays hidden, `[1]–[5]` quick-slots render, `WASD` movement, mouse aiming, `MANUAL` click-and-hold, and **strict cursor-targeted `AUTO` shooting** (no proximity snap, strict `hasLineOfSight`, no `bestOccluded`) are preserved intact. (`VERIFIED IN SOURCE`, `VERIFIED BY AUTOMATED TEST`)
- **Live desktop gameplay after Phase 14 edit:** `NOT VERIFIED` (initial QA hit the missing `isCompactViewport` import, which was fixed and rebuilt; second pass stopped by user takeover before gameplay check).
- **Narrow-desktop edge case (`POTENTIAL ISSUE`):** Resizing a mouse-only desktop window to `< 780px` wide or `< 520px` tall flips `isCompactViewport` to `true`, hiding `[1]–[5]` slots and disabling left-click `MANUAL` firing (`GameScene.js:227, 631`).
- **Desktop minor gap:** `GameScene` desktop mouse path relies on `pointerup`, `pointerupoutside`, and `window.blur` (no `pointercancel`/`gameout`). (`POTENTIAL ISSUE`)

---

## 9. Five-Weapon Compatibility

All 5 weapons (`pistol`, `shotgun`, `rifle`, `sniper`, `hmg` in `src/config.js:51-163`) route through the **single unified pipeline**: `resolveShootingIntent()` → `_fireActiveWeapon(aimAngle)` → `WeaponSystem.consumeShot()`. Zero weapon-specific bypasses exist. (`VERIFIED IN SOURCE`, `VERIFIED BY AUTOMATED TEST` for empty/reload across all 5 weapons)

- `shotgun` (6-pellet spread, `1.15×` flash), `sniper` (`pierce: 3`, radius `5`), `pistol` (infinite reserve), `rifle`, and `hmg` all respect right-stick aim direction, `fireRateMs`, magazine, and reload.
- Note (inherited): `WEAPONS[i].autoFire` remains unused; all 5 fire continuously while the right stick stays past `0.62`. (`VERIFIED IN SOURCE`)

---

## 10. Mobile HUD and Responsive Layout (Source-Calculated Geometry, Safe Insets = `0`)

*(All pixel calculations below are `VERIFIED IN SOURCE` mathematical projections; live visual inspection was not completed after the Phase 14 fix build.)*

### `360×800` (Touch Portrait)
- Left stick: `[18..122, 674..778]` | Right stick: `[230..342, 666..778]` (`108px` gap) | Badge: `[249..323, 641..659]`
- `RLD`: `[164..216, 655.68..707.68]` (clear of both sticks)
- **`SWAP`: `[252..304, 580..632]` vs Weapon Card: `[70..290, 550..604]` (`_blBounds [66..294, 546..608]`) → CRITICAL OVERLAP (`38×24px` visual, `42×28px` hit-blocked; `SWAP` center `(278, 606)` is INSIDE `_blBounds`).**
- Top HUD (`HP/Coins/Kills`, `MODE/MUTE/PAUSE`, `Wave`, `Boss HP`, `Rotate Tip`): non-overlapping horizontally; transient `showBanner` (`y:155..229`) briefly overlaps Boss HP/Rotate Tip.

### `390×844` (Touch Portrait)
- Left stick: `[18..122, 718..822]` | Right stick: `[260..372, 710..822]` (`138px` gap) | Badge: `[279..353, 685..703]`
- `RLD`: `[194..246, 699.68..751.68]` (clear)
- **`SWAP`: `[282..334, 624..676]` vs Weapon Card: `[85..305, 594..648]` (`_blBounds [81..309, 590..652]`) → CRITICAL OVERLAP (`23×24px` visual, `27×28px` hit-blocked; `SWAP` center `(308, 650)` is INSIDE `_blBounds`).**
- Top HUD & Rotate Tip: clear.

### `844×390` (Touch Landscape)
- Left stick: `[28..148, 252..372]` | Right stick: `[684..816, 240..372]` (`536px` gap)
- Weapon Card: `[320..524, 332..382]` (clear by `172px` left / `160px` right!)
- `RLD`: `[608..664, 241.04..297.04]` (clear)
- `SWAP`: `[710..766, 158..214]` vs Badge `[713..787, 215..233]` (`1px` visual gap; `11px` hit-slop overlap — `POTENTIAL ISSUE`).
- Top HUD & upper-left Buff stack: all clear.
- `MainMenuScene`: `~11px` total vertical slack across stacked text (`POTENTIAL ISSUE` with taller Android fonts).
- **`SettingsScene`: CRITICAL OVERFLOW/OVERLAP** (`AIM SENSITIVITY` & `REDUCED VFX` clip below `390px`; `RESET ALL PROGRESS` `[241..283]` draws over `MANUAL AIM`/`AUTO FIRE` `[234..278]`).

### `915×412` (Larger Landscape)
- All HUD, twin joysticks, and weapon card clear (`208px` left / `195px` right). Same `1px` `SWAP`-to-badge visual gap and `SettingsScene` vertical overflow.

### Touch Targets Below `40px`
- Rotate Tip `×` (`34×30px`, `HUD.js:276, 678`), MainMenu map pills (`38px` tall, `MainMenuScene.js:169`), Settings back button (`38×38px`, `SettingsScene.js:184`), Settings sliders (`28px` tall, `SettingsScene.js:107`). (`VERIFIED IN SOURCE`)

---

## 11. Android Browser Compatibility

- **Strong baseline (`VERIFIED IN SOURCE`):** `viewport-fit=cover`, `user-scalable=no`, `maximum-scale=1.0`, `100dvh` with `100%` fallback, `touch-action: none`, `overscroll-behavior-y: none`, `-webkit-touch-callout: none`, `user-select: none`, `sessionStorage`-safe rotate tip persistence, `activePointers: 3`.
- **Safe-area bug (`VERIFIED IN SOURCE`):** `VirtualJoystick.getSafeAreaInsets()` (`L8-33`) parses raw CSS `env(...)` strings with `parseFloat()` (`NaN → 0`) instead of sharing `HUD._readSafeInsets()`'s hidden DOM probe fallback.
- **Not implemented:** Fullscreen API, PWA manifest, `screen.orientation.lock()`.
- **Must test on device (`REQUIRES PHYSICAL DEVICE TESTING`):** Android Chrome edge back-gesture conflict near `padX=18/28`, dynamic URL bar `100dvh` jitter, real notch/cutout insets, OS font fallback width (`Oswald`), and thumb comfort.

---

## 12. Performance Review

- **Good improvements (`VERIFIED IN SOURCE`):**
  - `VirtualJoystick`: dirty-render keys quantized to `0.5px` thumb & `~1.9°` angle (zero idle redraws).
  - `HUD`: dirty-checked `modeBg`, `hpBarBg`, `hpText`, `bossBarGfx`, quick-slots, buff pills, `muteBtn.setIcon()`, `weaponIcon`.
  - `getComputedStyle` runs only inside `resize()`, never per frame.
  - Event listeners cleanly detached in `VirtualJoystick.destroy()`, `HUD.destroy()`, and `SettingsScene._clearSliderListeners()`.
- **Remaining minor churn (`POTENTIAL ISSUE`):**
  - `HUD.reloadBarGfx.clear()` and `HUD.vignetteGfx.clear()` run every frame (`HUD.js:967, 1059`).
  - Low-HP vignette redraws two full-screen thick `strokeRect`s (`32px`/`64px`) every frame when `HP <= 30%`.
  - Per-frame small allocations: `formatNumber()` (`2×/frame`), `{ ...lastState, ...state }`, `getMoveVector()`/`getAimState()`, `HexStringToColor` during boss fights, `new Set(unlockedWeapons)` on desktop.
  - `aimGfx.clear()` runs every frame even when idle (`GameScene.js:643`).
- **FPS Profiling:** `NOT VERIFIED` (no live FPS measurements captured).

---

## 13. Automated Test Results

Command executed: `npm run test:core` (`node tests/run-tests.mjs`)  
Result: **EXIT 0 — 31 / 31 PASS** (`VERIFIED BY AUTOMATED TEST`)

- **All 9 original core tests:** PASS
- **All 12 Phase 13 regression tests (shooting matrix, spawn `zone.r`, `completeMission`, boss+summons, swept bullets, audio aliases/throttling):** PASS
- **All 10 Phase 14 twin-stick tests:**
  1. Left joystick cardinal & diagonal directions — PASS
  2. Deadzone & displacement clamping — PASS
  3. Right joystick inner zone aims WITHOUT firing — PASS
  4. Right joystick outer zone aims AND fires continuously — PASS
  5. Stops firing on return inside threshold or release — PASS
  6. Simultaneous independent multitouch on both sticks — PASS
  7. Prevents single pointer ID owning both sticks — PASS
  8. Pointer cancel, focus-loss `resetAll()`, and blocked HUD points — PASS
  9. Reload & empty ammo restrictions across all 5 weapons — PASS
  10. Desktop cursor-targeted `AUTO` & `MANUAL` unaffected when `twinStick` is `null` — PASS

---

## 14. Production Build Results

Command executed: `npm run build` (`vite build`)  
Result: **EXIT 0 — built in `5.63s`** (`VERIFIED BY AUTOMATED TEST`)

```text
dist/index.html                   1.51 kB │ gzip:   0.68 kB
dist/bundle/index-o82Typt-.css    1.46 kB │ gzip:   0.58 kB
dist/bundle/index-CJv5jHvn.js   211.95 kB │ gzip:  60.40 kB
dist/bundle/phaser-Czz4FBZH.js 1481.77 kB │ gzip: 339.84 kB
Total dist files: 78 (74 local assets copied under dist/assets/)
```

Generated `dist/index.html` uses relative `./bundle/...` and `./assets/...` paths cleanly.

---

## 15. Static Hosting Readiness

- **Readiness:** **READY** (`VERIFIED IN SOURCE`)
- `vite.config.js` sets `base: './'`, outputs static `dist/`, zero backend, zero env vars, zero runtime external URLs (`package-lock.json` contains only standard npm registry metadata).
- **Recommended Free Hosting:** **GitHub Pages** (free, automatic CI via `actions/deploy-pages@v4`) or **Firebase Hosting — Spark plan** (free, zero billing required; note `firebase.json` not yet created). Netlify Drop / Cloudflare Pages also work directly with `dist/`.

---

## 16. Security and Repository Readiness

- **`.env` files:** None (`[]`). (`VERIFIED IN SOURCE`)
- **API keys / secrets / tokens / private keys:** None detected by regex scan. (`VERIFIED IN SOURCE`)
- **Runtime external URLs:** None in `src/`, `public/`, `index.html`, or `scripts/`. (`VERIFIED IN SOURCE`)
- **Personal information (`POTENTIAL ISSUE`):** `src/`, `public/`, `scripts/`, `tests/`, `index.html`, and `package.json` contain **zero** personal paths. However, **4 Markdown docs** (`FINAL_REPORT.md`, `PHASE_13_STABILIZATION_REPORT.md`, `PROJECT_STATUS.md`, `SHADOW_SURVIVAL_AUDIT_REPORT.md`) reference the local Windows path containing the OS username (`[Local Windows path]`). Scrub those path references before making a public repository if desired.
- **Asset Licensing:** All 74 local assets are original procedural SVGs/WAVs documented in `ASSET_CREDITS.md` (Phaser & Vite are MIT).
- **Public repo suitability:** Safe **after** optionally scrubbing the local Windows username path from those 4 `.md` reports.

---

## 17. Confirmed Issues

| ID | Severity | Issue | Location | Classification |
|---|---|---|---|---|
| **C1** | **Blocking** | Portrait `SWAP` button overlaps Weapon Card `_blBounds` at `360×800` and `390×844` (center inside blocked rect; taps swallowed) | `VirtualJoystick.js:604`, `HUD.js:731, 777` | `VERIFIED IN SOURCE` |
| **C2** | **Blocking** | `SettingsScene` clips `AIM SENSITIVITY`/`REDUCED VFX` and overlaps `RESET ALL PROGRESS` onto `SHOOTING MODE` at `844×390` & `915×412` | `SettingsScene.js:202-372` | `VERIFIED IN SOURCE` |
| **C3** | **High** | `VirtualJoystick.getSafeAreaInsets()` returns `0` on uncomputed CSS `env(...)` strings (unlike `HUD._readSafeInsets()`) | `VirtualJoystick.js:8-33` | `VERIFIED IN SOURCE` |
| **C4** | **Medium** | `SWAP` sits only `1px` above right-stick badge in landscape (`11px` hit-slop overlap) | `VirtualJoystick.js:604` | `VERIFIED IN SOURCE` |
| **C5** | **Medium** | Idle right-stick pill displays `'AUTO'` when `shootingMode === 'auto'`, even though twin-stick ignores `shootingMode` | `VirtualJoystick.js:352` | `VERIFIED IN SOURCE` |
| **C6** | **Low** | Touch targets `< 40px`: Rotate Tip `×` (`34×30`), map pills (`38`), Settings back (`38×38`), sliders (`28` tall) | `HUD.js:276`, `MainMenuScene.js:169`, `SettingsScene.js:107,184` | `VERIFIED IN SOURCE` |

---

## 18. Potential Issues and Testing Gaps

- Narrow mouse-only desktop (`<780w` or `<520h`) disables left-click `MANUAL` firing & hides `[1]–[5]` slots (`MenuUI.js:13-15`). (`POTENTIAL ISSUE`)
- Wide fixed-origin capture (`y >= 0.40h`) fires immediately when tapping far away in the lower-right (`TwinStickInput.js:218-221`). (`POTENTIAL ISSUE`)
- `MainMenuScene` `844×390` has only `~11px` slack above bottom stats strip. (`POTENTIAL ISSUE`)
- `resetAll()` does not clear `reloadQueued`/`switchQueued` or `_btnTimers`; `swapBtn` lacks click SFX. (`POTENTIAL ISSUE`)
- Remaining minor per-frame HUD churn (`reloadBarGfx`, `vignetteGfx`, `formatNumber()`). (`POTENTIAL ISSUE`)
- Post-fix live browser check for Desktop (`1280×720`), Landscape (`844×390`), and Portrait (`390×844` / `360×800`) was stopped by user takeover. (`NOT VERIFIED`)
- Zero real FPS profiling and zero physical Android device testing performed. (`NOT VERIFIED` / `REQUIRES PHYSICAL DEVICE TESTING`)

---

## 19. Physical Android Testing Checklist

- [ ] Install/open on Android Chrome (portrait & landscape) — confirm zero pull-to-refresh, pinch-zoom, or text selection.
- [ ] Verify notched display / gesture bar safe-area insets keep BOTH joysticks and HUD clear of cutouts & system bars.
- [ ] Test simultaneous left-thumb movement + right-thumb inner-zone aiming (no shots fired!) + outer-zone continuous firing (crimson glow halo).
- [ ] Release one thumb while keeping the other active — confirm independent stick persistence.
- [ ] Pull notification shade / switch apps / lock screen while holding both sticks — confirm zero stuck movement/firing upon return.
- [ ] Test Android back-swipe edge gesture near left/right sticks.
- [ ] Rotate portrait ↔ landscape mid-run — confirm layout cleanly resets with zero stuck input or overlaps.
- [ ] Verify `SWAP` and `RLD` buttons and all 5 weapons feel responsive during heavy waves (wave 5+ boss).
- [ ] Check sustained frame rate & device heat on a mid-range Android phone.

---

## 20. Final Recommendation

### Verdict: **READY AFTER MINOR FIXES**

The twin-stick math, multitouch state machine, desktop cursor-targeted regression safety, 5-weapon routing, 31 automated tests, and static production build are all solid. Fixing **C1** (portrait `SWAP` overlap), **C2** (`SettingsScene` landscape scroll/layout), **C3** (shared safe-area DOM probe), and **C4/C5** (`SWAP` gap + idle badge label) is a tiny ~30-minute patch that will make Phase 14 rock-solid to commit and test on a real Android phone.

### Files Recommended for Phase 14 Commit (after fixing C1–C5)
- `index.html`
- `src/styles/main.css`
- `src/systems/TwinStickInput.js`
- `src/systems/ZombieAISystem.js`
- `src/ui/VirtualJoystick.js`
- `src/ui/HUD.js`
- `src/ui/MenuUI.js`
- `src/scenes/GameScene.js`
- `src/scenes/MainMenuScene.js`
- `src/scenes/SettingsScene.js` *(once C2 fixed)*
- `tests/run-tests.mjs`

### Files to Exclude from Commit
- `node_modules/`, `dist/`, `*.log` (already ignored by `.gitignore`)
- Any future `.env` / credential files (none currently exist)
- Optionally keep or sanitize the 4 local-path-bearing `.md` reports before making a repo public.

### Blocking Fixes Before Deployment
1. Fix **C1**: Raise portrait weapon card higher (or move `SWAP` cleanly beside/above R-stick clear of `_blBounds`).
2. Fix **C2**: Make `SettingsScene` scrollable or use a 2-column layout when `height < 520`.
3. Fix **C3**: Reuse `HUD`'s DOM `env(...)` probe in `VirtualJoystick.getSafeAreaInsets()`.
4. Run a fresh post-fix live browser pass on `1280×720`, `844×390`, `390×844`, and `360×800`, then test on a physical Android phone.

### Recommended Free Hosting Method
**GitHub Pages** (`base: './'` is already configured in `vite.config.js` — zero billing, zero config files beyond a small Pages Action workflow), or **Firebase Hosting on the free Spark plan**.
