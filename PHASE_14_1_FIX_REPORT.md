# SHADOW SURVIVAL — PHASE 14.1 FIX REPORT
## Mobile Fixes & Regression Hardening

**Project:** SHADOW SURVIVAL (Phaser `3.90.0`, Vite `6.4.6`, JavaScript ES Modules, LocalStorage, local SVG/WAV assets)  
**Phase 13 Baseline Commit:** `5a06cb1` (branch `main`; uncommitted Phase 14 + Phase 14.1 changes left in working tree per Git rules)  
**Audit Reference:** [PHASE_14_FINAL_TECHNICAL_AUDIT.md](file:///C:/Users/ROSHAN/OneDrive/Desktop/game%20dev/SHADOW%20SURVIVAL/PHASE_14_FINAL_TECHNICAL_AUDIT.md)

---

## 1. Audit Findings Addressed

| Finding | Severity | Resolution | Verification Status |
|---|---|---|---|
| **C1** — Portrait `SWAP` overlaps weapon card `_blBounds` at `360×800` & `390×844` | Blocking | Extracted shared `computeTwinStickLayout()` in `src/utils/mobileLayout.js` used by both `HUD.js` and `VirtualJoystick.js`. Portrait weapon card is now anchored cleanly above `swapHitBounds.top - 10` while keeping `_blBounds` touch blocking intact. | `VERIFIED IN SOURCE` / `VERIFIED BY AUTOMATED TEST` |
| **C2** — `SettingsScene` clips `AIM SENSITIVITY` / `REDUCED VFX` and overlaps `RESET ALL PROGRESS` onto `SHOOTING MODE` at `844×390` & `915×412` | Blocking | Extracted pure `computeSettingsLayout()` with a compact 2-column landscape layout (`mode: 'landscape-2col'`) and separated bottom footer bar when `width > height && height < 520`, preserving single-column layout on desktop and portrait. Updated `_createSlider()` to respect caller `rowH`. | `VERIFIED IN SOURCE` / `VERIFIED BY AUTOMATED TEST` |
| **C3** — `VirtualJoystick.getSafeAreaInsets()` returns `0` on uncomputed `env(...)` CSS strings | High | Unified both `VirtualJoystick.getSafeAreaInsets()` and `HUD._readSafeInsets()` to delegate to shared `readSafeAreaInsets()` (all 4 directions: `top`, `right`, `bottom`, `left`, temporary hidden DOM probe removed in `finally`, zero per-frame DOM reads). | `VERIFIED IN SOURCE` / `VERIFIED BY AUTOMATED TEST` |
| **C4** — Landscape `SWAP` / right-stick badge spacing (`1px` visual gap / `11px` hit-slop overlap) | Medium | Positioned `SWAP` above `badgeBounds.top - btnRadius - BUTTON_HIT_SLOP - (short ? 8 : 14)` using shared `BUTTON_HIT_SLOP = 12` so full interactive hit bounds clear the badge at `844×390` & `915×412`. | `VERIFIED IN SOURCE` / `VERIFIED BY AUTOMATED TEST` |
| **C5** — Misleading `'AUTO'` label on twin-stick idle badge | Medium | Removed `this.isAutoMode` `'AUTO'` branch from `VirtualJoystick._drawRightStick()`. Idle badge always renders neutral `'AIM / FIRE'` (`pillW = 74`); `'AIM'` (amber) for inner zone and `'FIRE'` (crimson halo + badge) for outer zone. Desktop `AUTO`/`MANUAL` settings remain untouched. | `VERIFIED IN SOURCE` |
| **C6** — Touch targets `< 40px` | Low | Raised `SettingsScene` back button from `38×38` to `40×40` on compact viewports (`42×42` desktop). Other minor `< 40px` targets (Rotate Tip `×`, MainMenu map pills, slider zone height `28px`) were intentionally left unchanged to minimize scope. | `VERIFIED IN SOURCE` (partial) |
| **Potential Issue** — Fixed-origin wide capture (`y >= 0.40h`) | Medium | Tightened `TwinStickController.onPointerDown()` to origin-proximity capture only (`distRight <= rightMaxRadius * 2.25`, `distLeft <= leftMaxRadius * 2.3`). | `VERIFIED IN SOURCE` / `VERIFIED BY AUTOMATED TEST` |
| **Potential Issue** — Narrow mouse-only desktop classified as touch | High | Added `shouldUseTouchControls({ width, height, hasCoarsePointer })`; `MenuUI.isCompactViewport()` delegates to it so `640×720`, `720×480`, `1280×720`, and `1920×1080` fine-pointer windows retain desktop mouse/keyboard controls. | `VERIFIED IN SOURCE` / `VERIFIED BY AUTOMATED TEST` |
| **Potential Issue** — Incomplete `resetAll()` cleanup & missing `SWAP` click SFX | Medium | Updated `VirtualJoystick.resetAll()` to clear `_btnTimers`, clear `_btnPointerIds`, zero `reloadQueued`/`switchQueued`, reset button pressed visuals and scale to `1`, and reset sticks. Added `button_click` SFX in `GameScene.js` on `consumeSwitchWeapon()`. | `VERIFIED IN SOURCE` / `VERIFIED BY AUTOMATED TEST` |

---

## 2. Files Changed in Working Tree

From `git status --short` (uncommitted on top of Phase 13 commit `5a06cb1`, including prior Phase 14 files):

- **New in Phase 14.1:**
  - `src/utils/mobileLayout.js` (pure ES module, zero Phaser imports)
- **Modified in Phase 14.1 (and/or Phase 14):**
  - `src/systems/TwinStickInput.js` (tightened origin-proximity capture)
  - `src/ui/VirtualJoystick.js` (shared layout & safe-area probe, C5 neutral idle badge, `BUTTON_HIT_SLOP`, hardened `resetAll()`)
  - `src/ui/HUD.js` (shared `readSafeAreaInsets()` & `computeTwinStickLayout()` weapon card placement)
  - `src/ui/MenuUI.js` (`isCompactViewport()` delegates to `shouldUseTouchControls()`)
  - `src/scenes/SettingsScene.js` (shared `computeSettingsLayout()`, compact 2-column landscape + footer, `rowH` slider param, `40×40` compact back button)
  - `src/scenes/GameScene.js` (`button_click` SFX on mobile `SWAP` consume)
  - `tests/run-tests.mjs` (31 existing tests preserved + 9 new Phase 14.1 regression tests = **40/40 passing**)
- **Prior Phase 14 files preserved untouched in working tree:**
  - `index.html`
  - `src/styles/main.css`
  - `src/scenes/MainMenuScene.js`
  - `src/systems/ZombieAISystem.js`
- **Documentation / Report:**
  - `PHASE_14_FINAL_TECHNICAL_AUDIT.md` (untracked, left unchanged)
  - `PHASE_14_1_FIX_REPORT.md` (this report, untracked)

---

## 3. C1–C5 Resolution Details

### C1 — Portrait `SWAP` Button Overlap
- **Root cause:** `HUD.js` and `VirtualJoystick.js` calculated portrait weapon card and `SWAP` positions independently, placing `SWAP`'s center inside `_blBounds` at `360×800` and `390×844` so `isBlockedPoint` swallowed taps.
- **Fix:** `computeTwinStickLayout(width, height, safeArea)` computes `swapHitBounds` (using `btnRadius + BUTTON_HIT_SLOP`) first and clamps the portrait weapon card `maxBottom = swapHitBounds.top - 10`, preserving `weaponCardBlockedBounds` (`_blBounds`) touch blocking.
- **Result:** Zero overlap at `360×800` and `390×844` (`VERIFIED BY AUTOMATED TEST`).

### C2 — `SettingsScene` Landscape Overflow
- **Root cause:** Fixed single-column vertical stacking exceeded `390px`–`412px` height in landscape, clipping lower controls and pushing `RESET ALL PROGRESS` over shooting-mode buttons.
- **Fix:** `computeSettingsLayout(width, height)` switches to `landscape-2col` when `width > height && height < 520` (`panelW <= 780`, `panelH <= 356`), placing Music/SFX controls in the left column, Shooting Mode/Aim Sensitivity/Reduced VFX in the right column, a visual divider at `dividerY = 192`, and `RESET ALL PROGRESS` isolated in a bottom footer bar (`resetTop = Math.max(dividerY + 12, panelH - footerBtnH - 14)`). Single-column desktop/portrait layout is preserved. `_createSlider()` now accepts `rowH` (default `54`) so rendered height matches layout math (`52px` in 2-col landscape).
- **Result:** All 10 controls fit strictly inside the panel with zero overlap and `>= 12px` vertical separation between `resetBtn` and `manualBtn`/`autoBtn`/`fxBtn` at `844×390`, `915×412`, `390×844`, `360×800`, and `1280×720` (`VERIFIED BY AUTOMATED TEST`).

### C3 — Safe-Area Insets
- **Root cause:** `VirtualJoystick.getSafeAreaInsets()` parsed raw `getPropertyValue()` strings with `parseFloat()`, turning uncomputed `env(safe-area-inset-*)` strings into `NaN → 0`, duplicating logic separate from `HUD._readSafeInsets()`.
- **Fix:** `parseSafeInsetValue()` rejects empty strings, `env(...)`, `var(...)`, `NaN`, and negative numbers. `readSafeAreaInsets(win, doc)` reads all four directions (`top`, `right`, `bottom`, `left`) on init/resize only; when any CSS custom property is uncomputed, it appends a single temporary hidden `div` probe using `padding: var(--sat,0px) var(--sar,0px) var(--sab,0px) var(--sal,0px)`, reads computed paddings, and removes the probe in `finally`. Both `HUD._readSafeInsets()` and `VirtualJoystick.getSafeAreaInsets()` call `readSafeAreaInsets()`.
- **Note:** Real notch / cutout rendering still `REQUIRES PHYSICAL DEVICE TESTING`.

### C4 — Landscape `SWAP`/Badge Spacing
- **Root cause:** `SWAP` sat `1px` above the right-stick status badge in landscape, causing `11px` overlap with the `12px` interactive hit slop.
- **Fix:** `computeTwinStickLayout()` anchors `swapY` at `Math.max(safeTop + btnRadius + 68, badgeBounds.top - btnRadius - BUTTON_HIT_SLOP - (short ? 8 : 14))`.
- **Result:** `swapHitBounds.bottom <= badgeBounds.top - 6` at `844×390` and `915×412`, with no overlap against weapon card or RLD button (`VERIFIED BY AUTOMATED TEST`).

### C5 — Misleading `'AUTO'` Label
- **Root cause:** `VirtualJoystick._drawRightStick()` displayed `'AUTO'` in green whenever desktop `shootingMode === 'auto'`, even though twin-stick firing strictly follows the right-stick outer threshold.
- **Fix:** Removed `this.isAutoMode` from `_drawRightStick()` render key and idle badge text/colors/width. Idle badge now always displays `'AIM / FIRE'` (`pillW = 74`); `'AIM'` (amber, `pillW = 48`) when aiming in inner zone; `'FIRE'` (crimson halo + badge, `pillW = 48`) when crossing the outer firing threshold. `setFireButtonMode()` remains as a harmless caller-compatibility no-op setter. Desktop `AUTO`/`MANUAL` settings and HUD mode badge are untouched.

---

## 4. Fixed-Origin Touch Capture Investigation

- **Previous behavior:** `TwinStickController.onPointerDown()` fell back to capturing any tap with `y >= 0.40 * height` in the left/right half of the screen, which could snap a mid-screen tap straight into the right stick's outer firing zone and discharge an unintended shot.
- **Decision:** Replace wide half-screen fallback with origin-proximity capture: `nearRight = distRight <= rightMaxRadius * 2.25` and `nearLeft = distLeft <= leftMaxRadius * 2.3`. Overlapping radii on very narrow screens pick the closer origin.
- **Tradeoff:** Players must touch reasonably close to the visible stick base rather than anywhere in the lower 60% of the screen. Accidental mid-screen taps no longer fire weapons.
- **Preserved:** Independent multitouch, inner-zone aim-only, outer-zone continuous firing, blocked-point rejection for HUD/buttons, and single-pointer exclusivity.

---

## 5. Narrow Desktop Investigation

- **Previous behavior:** `isCompactViewport()` treated narrow desktop windows as compact mobile viewports, hiding `[1]–[5]` keyboard slots and activating twin-stick controls / disabling left-click `MANUAL` firing.
- **Fix:** `shouldUseTouchControls({ width, height, hasCoarsePointer })` returns `true` only when:
  1. `hasCoarsePointer` is `true` (real touch phones/tablets), OR
  2. Phone-narrow portrait (`height > width && width < 520`), OR
  3. Phone-short landscape (`width >= height && height <= 430 && width <= 960`).
- **Result:** Fine-pointer narrow desktop windows (`640×720`, `720×480`, `1280×720`, `1920×1080`) stay on desktop mouse/keyboard controls (`VERIFIED BY AUTOMATED TEST`).

---

## 6. Pointer Reset & Cleanup Improvements

- `VirtualJoystick.resetAll()` now:
  1. Calls `this._clearTimers()` to cancel pending `_btnTimers.reload` and `_btnTimers.swap` timers (`remove(false)`).
  2. Clears `this._btnPointerIds`.
  3. Resets `this.reloadQueued = false` and `this.switchQueued = false` so queued reloads or weapon switches cannot fire unexpectedly after pause/focus-loss/cancel/death/restart.
  4. Resets `reloadBtn`/`swapBtn` pressed visuals (`draw(false)`) and container scale (`setScale(1)`) when still mounted.
  5. Calls `this.controller.resetAll()` and redraws sticks when mounted.
- Verified in Node.js test invoking `VirtualJoystick.prototype.resetAll` against mock timers/buttons/controller (`VERIFIED BY AUTOMATED TEST`).

---

## 7. New Automated Tests (9 Added, 40 Total)

All 31 prior Core, Phase 13, and Phase 14 tests were preserved intact. Added:

1. `C1: Portrait SWAP full hit area stays clear of weapon card blocked bounds at 360x800`
2. `C1: Portrait SWAP full hit area stays clear of weapon card blocked bounds at 390x844`
3. `C4: Landscape SWAP, badge, RLD, and weapon card hit areas never overlap (844x390 & 915x412)`
4. `C2: SettingsScene layout fits inside panel with zero overlap at 844x390, 915x412, 390x844, 360x800, 1280x720`
5. `C3: parseSafeInsetValue rejects invalid, empty, env(), var(), NaN, and negative values`
6. `C3: readSafeAreaInsets reads all 4 directions via DOM probe fallback and removes probe`
7. `Narrow desktop mouse windows stay desktop; phones and coarse pointers get touch controls`
8. `Origin-proximity capture rejects far mid-screen taps and avoids accidental outer-zone shots`
9. `VirtualJoystick.resetAll clears pending queued actions, button pointers, and timers cleanly`

---

## 8. Actual Automated Test Results

Command: `npm.cmd run test:core` (exit code `0`)  
Result: **`ALL 40 CORE, PHASE 13, PHASE 14 & PHASE 14.1 REGRESSION TESTS PASSED.`**  
Classification: `VERIFIED BY AUTOMATED TEST`

(No stderr errors or skipped tests.)

---

## 9. Actual Production Build Results

Command: `npm.cmd run build` (exit code `0`, built in `5.39s`)  
Modules transformed: `44`

```text
dist/index.html                    1.51 kB │ gzip:   0.68 kB
dist/bundle/index-o82Typt-.css     1.46 kB │ gzip:   0.58 kB
dist/bundle/index-XL7rp9dp.js    215.19 kB │ gzip:  61.85 kB
dist/bundle/phaser-Czz4FBZH.js 1,481.77 kB │ gzip: 339.84 kB
```

Classification: `VERIFIED IN SOURCE` / build verified cleanly with zero errors.

---

## 10. Desktop Regression Preservation

- Desktop cursor-targeted `AUTO` (requires cursor over valid enemy, strict LOS, no proximity auto-aim): preserved and passing (`VERIFIED BY AUTOMATED TEST`).
- Desktop `MANUAL` (left click/hold, aim toward cursor, no accidental mobile trigger on narrow desktop windows): preserved and passing (`VERIFIED BY AUTOMATED TEST`).
- WASD movement, `[1]–[5]` weapon quick-slots, Pause/Resume, and all 5 weapon reload/empty checks: preserved (`VERIFIED IN SOURCE` / `VERIFIED BY AUTOMATED TEST`).

---

## 11. Remaining Limitations & Unchanged Items

- **Unchanged C6 minor touch targets (`VERIFIED IN SOURCE`):** Rotate Tip `×` (`34×30`), `MainMenuScene` map pills (`38px`), and `SettingsScene` slider drag zone height (`28px`). Left unchanged to avoid unnecessary layout churn; consider enlarging during real-device ergonomics polish.
- **Live browser verification (`NOT VERIFIED`):** Not re-run in Phase 14.1 per task scope (avoided unstable browser automation). Visual rendering of `SettingsScene` 2-col text clipping and portrait/landscape HUD should be spot-checked in a real browser / device.
- **Performance profiling (`NOT VERIFIED`):** No real FPS measurements taken in Phase 14.1. Minor per-frame HUD churn noted in the Phase 14 audit remains deferred.
- **Deferred Phase 13 P2 backlog:** Unchanged (out of scope for Phase 14.1).
- **Local Windows path references in 4 earlier `.md` docs:** Still noted from Phase 14 security review if preparing a public GitHub repo.

---

## 12. Physical Android Testing Still Required

`REQUIRES PHYSICAL DEVICE TESTING` — **Zero physical Android device testing has been performed.** Before public release, test on a real Android phone (Android Chrome):

- [ ] Portrait (`360×800` / `390×844`) & landscape (`844×390` / `915×412`) visual layout, `SWAP` & `RLD` tap accuracy, zero scroll/zoom/selection.
- [ ] Notched screen & gesture-bar safe-area insets on real hardware (`readSafeAreaInsets()` DOM probe).
- [ ] Simultaneous left-thumb movement + right-thumb inner-zone aiming (no shots) + outer-zone continuous firing (crimson halo).
- [ ] Origin-proximity feel (whether `2.25x` / `2.3x` feels natural with thumb drift during intense waves).
- [ ] Interruption recovery: app switch, notification shade, lock screen, orientation rotation mid-wave.
- [ ] `SettingsScene` 2-column readability & slider touch ergonomics in landscape.
- [ ] Sustained FPS & thermals on mid-range hardware.

---

## Final Recommendation

**READY FOR PHASE 14 / 14.1 COMMIT AND REAL-DEVICE TESTING**

All confirmed blocking/high/medium audit issues (**C1–C5**) and the three prioritized potential issues (fixed-origin capture, narrow desktop classification, `resetAll()` cleanup) are resolved with shared pure layout/input helpers, **40/40 automated tests passing**, and a clean **Vite production build**. No files were staged, committed, pushed, or deployed; the working tree is ready for review and commit.
