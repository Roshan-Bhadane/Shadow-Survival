# SHADOW SURVIVAL — PROJECT STATUS

**Status:** Phase 15 Implementation Complete (awaiting physical Android verification & commit)
**Folder:** `[Local project root]`
**Tagline:** THE DEAD ARE COMING. HOW LONG WILL YOU SURVIVE?
**Live URL:** https://roshan-bhadane.github.io/Shadow-Survival/

## Completed Phases
- [x] Phase 0–12 — Full build (10 scenes, 74 local assets, 3 maps, 5 weapons, 5 zombie types, 3 bosses, Campaign & Survival modes, Shop, Achievements, Save system)
- [x] Technical Audit — [SHADOW_SURVIVAL_AUDIT_REPORT.md](SHADOW_SURVIVAL_AUDIT_REPORT.md)
- [x] **Phase 13 — P0/P1 Stabilization & Cursor-Targeted Shooting** (`5a06cb1`) — [PHASE_13_STABILIZATION_REPORT.md](PHASE_13_STABILIZATION_REPORT.md):
  - Git initialized, cursor-targeted `AUTO` shooting with strict LOS, input/HUD/audio/save/wave/boss stabilization (`21/21` tests).
- [x] **Phase 14 & 14.1 — Mobile Twin-Stick Controls & Layout Hardening** (`dbd1340` / `b8c3909`) — [PHASE_14_FINAL_TECHNICAL_AUDIT.md](PHASE_14_FINAL_TECHNICAL_AUDIT.md), [PHASE_14_1_FIX_REPORT.md](PHASE_14_1_FIX_REPORT.md):
  - Twin virtual joysticks, shared `mobileLayout.js`, safe-area DOM probe, narrow-desktop guard, GitHub Pages CI deployment (`40/40` tests).
- [x] **Phase 15 — Immersive Landscape Mode, PWA Installation & Customizable Mobile Controls** (uncommitted working tree) — [PHASE_15_IMPLEMENTATION_REPORT.md](PHASE_15_IMPLEMENTATION_REPORT.md):
  - Full-viewport portrait-blocking `#orientation-guard` overlay with safe-area padding, animated rotating-phone illustration, and automatic `GameScene` pause/resume.
  - Fullscreen API + `screen.orientation.lock('landscape')` helpers wired into `MainMenuScene`, `PauseScene`, and `SettingsScene`.
  - Subpath-safe PWA (`public/manifest.webmanifest`, versioned `public/sw.js` `shadow-survival-v15-1`, 4 generated local RGBA PNG icons, `src/utils/pwa.js`, in-game install guide & update prompt).
  - Full mobile control customizer (`src/systems/MobileControlsConfig.js`, `src/scenes/ControlCustomizerScene.js`) with drag-and-drop positioning, snap guides, safe-area clamping, individual size/opacity (`20%–100%`), independent move/aim sensitivity/deadZone/`maxResponse`/`fireThreshold`, and LocalStorage persistence.
  - **Verification:** **46 / 46 automated tests PASS**, **`vite build` EXIT 0 (`6.02s`, `48` modules)**, all 7 PWA files verified in `dist/`. Physical Android device testing still required.
- [ ] Physical Android device QA & optional Phase 13 P2 visual polish backlog (see `PHASE_15_IMPLEMENTATION_REPORT.md` & `PHASE_13_STABILIZATION_REPORT.md`)
