# SHADOW SURVIVAL — PROJECT STATUS

**Status:** Phase 16 & Phase 17 Implementation Complete (awaiting review, commit approval & visual/device QA)
**Folder:** `[Local project root]`
**Tagline:** THE DEAD ARE COMING. HOW LONG WILL YOU SURVIVE?
**Live URL:** https://roshan-bhadane.github.io/Shadow-Survival/

## Completed Phases
- [x] Phase 0–12 — Full build (10 scenes, 74 local assets, 3 maps, 5 weapons, 5 zombie types, 3 bosses, Campaign & Survival modes, Shop, Achievements, Save system)
- [x] Technical Audit — [SHADOW_SURVIVAL_AUDIT_REPORT.md](SHADOW_SURVIVAL_AUDIT_REPORT.md)
- [x] **Phase 13 — P0/P1 Stabilization & Cursor-Targeted Shooting** (`5a06cb1`) — [PHASE_13_STABILIZATION_REPORT.md](PHASE_13_STABILIZATION_REPORT.md) (`21/21` tests)
- [x] **Phase 14 & 14.1 — Mobile Twin-Stick Controls & Layout Hardening** (`dbd1340` / `b8c3909`) — [PHASE_14_FINAL_TECHNICAL_AUDIT.md](PHASE_14_FINAL_TECHNICAL_AUDIT.md), [PHASE_14_1_FIX_REPORT.md](PHASE_14_1_FIX_REPORT.md) (`40/40` tests)
- [x] **Phase 15 — Immersive Landscape Mode, PWA Installation & Customizable Mobile Controls** (`e1b5d77`) — [PHASE_15_IMPLEMENTATION_REPORT.md](PHASE_15_IMPLEMENTATION_REPORT.md) (`46/46` tests)
- [x] **Phase 16 — Android UI Fixes & Tactical Camera Zoom System** (uncommitted working tree) — [PHASE_16_IMPLEMENTATION_REPORT.md](PHASE_16_IMPLEMENTATION_REPORT.md):
  - Fixed `MainMenuScene` bottom nav/stats overlap, `GameOverScene` stat-card/button overlap, `PauseScene` `'CUSTOMIZE LAYOUT'` naming, `CameraZoomSystem.js` (`1x`–`4x` zoom-out + dedicated `uiCamera`), and customizable `scopeBtn` (`51/51` tests).
- [x] **Phase 17 — Armory Redesign & Survivor Avatar Customization** (uncommitted working tree) — [PHASE_17_IMPLEMENTATION_REPORT.md](PHASE_17_IMPLEMENTATION_REPORT.md):
  - Redesigned `ShopScene.js` into a zero-scroll 2-column mobile-landscape Armory (`computeArmoryLayout()`, full weapon names, survivor upgrades on left, 2×3 weapon upgrade grid & locked upgrade preview on right, `SURVIVOR` shortcut).
  - Built separate `SurvivorCustomizationScene.js` with live top-down gameplay preview (`player_sheet` + `player_idle` + shared `SurvivorAppearanceSystem.js` layered cosmetics).
  - Added `CosmeticCatalog.js` (4 categories, 19 cosmetic-only items) and isolated `CosmeticSaveManager.js` (`shadow_survival_cosmetics_v1`, spends via `SaveManager.spendCoins()`).
  - Integrated real in-game appearance rendering inside `Player.js` and `GameScene.js` (zero hitbox/collision/animation changes).
  - **Verification:** **56 / 56 automated tests PASS**, **`vite build` EXIT 0 (`5.67s`, `53` modules)**. Live visual QA & physical Android testing still required before release.
- [ ] Live visual QA, physical Android device testing & optional Phase 13 P2 visual polish backlog (see `PHASE_17_IMPLEMENTATION_REPORT.md` & `PHASE_13_STABILIZATION_REPORT.md`)
