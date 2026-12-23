# SHADOW SURVIVAL — PHASE 17 IMPLEMENTATION REPORT
## Armory Mobile Landscape Redesign + Survivor Avatar Customization

**Project:** SHADOW SURVIVAL (Phaser `3.90.0`, Vite `6.4.6`, JavaScript ES Modules, LocalStorage, PWA, GitHub Pages)  
**Baseline Commit:** `e1b5d77` (`Add immersive mobile mode and customizable controls`; uncommitted Phase 16 + Phase 17 work preserved intact in working tree awaiting approval)  
**Repository:** `https://github.com/Roshan-Bhadane/Shadow-Survival` (`main`)  
**Live Game:** `https://roshan-bhadane.github.io/Shadow-Survival/`

---

## 1. Initial Project Condition & Architecture Inspected

- Working tree contained uncommitted Phase 16 changes (`CameraZoomSystem.js`, `MainMenuScene.js`, `GameOverScene.js`, `PauseScene.js`, `GameScene.js`, `MobileControlsConfig.js`, `VirtualJoystick.js`, `ControlCustomizerScene.js`, `mobileLayout.js`, `tests/run-tests.mjs`, `PHASE_16_IMPLEMENTATION_REPORT.md`, `PROJECT_STATUS.md`) — **100% preserved, zero overwrites**.
- Inspected `ShopScene.js`: previously used 5 horizontal weapon tabs (truncated to 5 characters via `w.shortName.slice(0, 5)` on compact viewports) and a vertically stacked layout forcing full-page scrolling on Android landscape.
- Inspected `Player.js` and `public/assets/player/player_sheet.svg`: single 8-frame `96×96` top-down SVG spritesheet (`768×96`, soldier centered around `(44, 48)` facing `+X`, scaled `0.78×`). Ideal for lightweight **layered top-down cosmetic graphics** (`cosmeticBackGfx` + `cosmeticTopGfx` + character base tint) aligned directly with `player.sprite` and completely neutral to hitboxes/collisions.
- Inspected `SaveManager.js`: single `shadow_survival_save_v1` store with `spendCoins()`. Isolated cosmetics into `shadow_survival_cosmetics_v1` while routing **every** coin deduction through `SaveManager.spendCoins()`.

---

## 2. Multi-Agent Execution & File Ownership

Three parallel agents + Lead Agent integration with disjoint ownership:
1. **Armory & MainMenu UI Engineer** — `src/utils/mobileLayout.js`, `src/scenes/ShopScene.js`, `src/scenes/MainMenuScene.js`
2. **Cosmetics & Player Appearance Engineer** — `src/systems/CosmeticCatalog.js`, `src/systems/CosmeticSaveManager.js`, `src/systems/SurvivorAppearanceSystem.js`, `src/entities/Player.js`
3. **Survivor Customization UI Engineer** — `src/scenes/SurvivorCustomizationScene.js`
4. **Lead Agent** — `src/scenes/BootScene.js`, `src/main.js`, `src/scenes/GameScene.js`, `tests/run-tests.mjs`, build verification, and reports.

---

## 3. Files Added & Modified

**New files (Phase 17):**
- `src/systems/CosmeticCatalog.js` (pure ES module, zero Phaser imports)
- `src/systems/CosmeticSaveManager.js` (pure ES module, zero Phaser imports)
- `src/systems/SurvivorAppearanceSystem.js` (pure `getAppearanceRenderSpec()` + shared Phaser layered renderer)
- `src/scenes/SurvivorCustomizationScene.js` (full interactive top-down customizer scene)
- `PHASE_17_IMPLEMENTATION_REPORT.md`

**Modified in Phase 17:**
- `src/utils/mobileLayout.js` (added `computeArmoryLayout()`; added `survivorBtn` to `computeMainMenuLayout()`)
- `src/scenes/ShopScene.js` (2-column mobile landscape Armory redesign, full weapon names, visible locked upgrade preview, header `SURVIVOR` link, mask cleanup)
- `src/scenes/MainMenuScene.js` (added `SURVIVOR` entry button opening `SurvivorCustomizationScene`)
- `src/entities/Player.js` (layered top-down cosmetics synced with `sprite` transform, `baseTint` preserved with hit-flash/damage-aura, `setAppearance()`, `destroy()` cleanup)
- `src/scenes/BootScene.js` (registered `cosmeticSaveManager` singleton in Phaser registry)
- `src/main.js` (registered `SurvivorCustomizationScene`)
- `src/scenes/GameScene.js` (passes equipped appearance to `new Player(...)`, added `applyAppearance()`)
- `tests/run-tests.mjs` (51 prior + 5 new Phase 17 test suites = **56 / 56 passing**)
- `PROJECT_STATUS.md`

---

## 4. Armory Redesign Details (`ShopScene.js` + `mobileLayout.js`)

- **Mobile Landscape (`width > height && height < 540`) — 2-Column Split (`landscape-split`):**
  - Compact safe-area-aware header (`44–48px`): Back button, `ARMORY`, dedicated **`SURVIVOR`** button (navigates to `SurvivorCustomizationScene`), and coin pill.
  - **Left Column (`clamp(bodyW * 0.29, 210, 260)`):**
    - Vertical 5-weapon selector displaying **full weapon names** (removed `.slice(0, 5)` truncation), clear `EQUIPPED` / `OWNED` / `LOCKED` indicators, and amber active selection highlight.
    - Compact **Survivor Upgrades** cards directly beneath weapons (exact existing `PLAYER_UPGRADES` logic, costs, effects, and `saveManager.upgradePlayer()` calls).
  - **Right Column (`bodyW - leftW - colGap`):**
    - Horizontal **Weapon Showcase**: weapon preview texture, full name, status badge, description, live `DMG` / `RPM` / `MAG` / `RLD` stats, and always-visible **Equip / Unlock** button.
    - Compact **2×3 Weapon Upgrades Grid**: displays ALL 5 `WEAPON_UPGRADE_STATS` with level pips, cost, and buy button — **even for locked weapons** (with `"UNLOCK WEAPON TO UPGRADE"` notice) plus a 6th tier/status summary card.
- **Desktop & Portrait:** Preserved classic layouts with full `w.shortName` labels (no truncation).
- **Zero full-page scroll** mathematically verified across `760×330`, `800×360`, `844×390`, `854×393`, `915×412`, and `960×432` (with and without notch/gesture safe-area insets).

---

## 5. Survivor Customization Feature (`SurvivorCustomizationScene.js`)

- **Separate Entry Points:** Dedicated **`SURVIVOR`** button on `MainMenuScene` (`4-up` compact row `SHOP | SURVIVOR | AWARDS | SETTINGS` on short landscape; `2-up` `SHOP | SURVIVOR` row on desktop/portrait) AND header **`SURVIVOR`** shortcut inside `ShopScene`.
- **Real Top-Down Gameplay Preview:** Renders the **exact same `player_sheet` spritesheet playing `player_idle`** (`registerEntityAnimations()`) plus **`createCosmeticLayers()`** from `SurvivorAppearanceSystem.js` at large crisp scale (`2.0×–3.15×`) inside a tactical grid arena disc.
- **Controls:** `⟲` / `⟳` ±45° rotate buttons, `SWAY ON` / `SWAY OFF` toggle (auto-disabled under `reducedEffects`), and `RESET` preview button.
- **Preview Isolation:** Selecting locked/unowned items updates the live preview immediately without spending coins or changing equipped gear until the player explicitly taps **`BUY`** or **`EQUIP`**.
- **Item States:** Clearly distinguishes `EQUIPPED`, `OWNED`, `AVAILABLE TO BUY` (`<cost> C`), and `LOCKED` (`NEED <cost> C` / achievement requirement).

---

## 6. Character Rendering Architecture (`SurvivorAppearanceSystem.js` + `Player.js`)

- **Zero-per-frame redraw cost:** `createCosmeticLayers()` renders `backGfx` (depth `21.8`, backpack/accessory layer) and `topGfx` (depth `22.4`, outfit shoulders/vest/trim + headgear/visor/mask/beret) **only** when appearance or scale changes (dirty-key cached!).
- **Lockstep alignment:** Coordinates match `public/assets/player/player_sheet.svg` (`96×96` frame, soldier origin `(-4, 0)`, helmet `(-3, 0)` r=`11.2`, backpack `-28..-14, -13..13`, shoulders `-16..8, -20..20`). `Player.update()` syncs `setPosition(this.x, this.y)` and `setRotation(this.angle)` with `this.sprite`.
- **Base tint preservation:** Character `baseTint` persists when not hit-flashing or damage-pulsing.
- **Gameplay neutrality:** Hitbox (`this.radius = options.radius ?? 18`), movement speed, health, armor, collisions, weapons, shooting, camera zoom, and animations are **100% unchanged**.

---

## 7. Cosmetic Catalog (`CosmeticCatalog.js` — 19 Cosmetic-Only Items)

| Category | Items | Unlock Methods |
|---|---|---|
| `characters` (4) | Field Survivor (default), Tactical Soldier (`180 C`), Desert Scout (`260 C`), Night Operative (`zombie_hunter` or `420 C`) | Default, Coins, Achievement-or-Coins |
| `outfits` (6) | Standard Olive (default), Urban Slate (`120 C`), Desert Tan (`160 C`), Hazard Amber (`220 C`), Zombie Hunter (`300 C`), Spec-Ops Black (`wave_survivor` or `380 C`) | Default, Coins, Achievement-or-Coins |
| `headgear` (5) | Combat Helmet (default), Recon Cap (`90 C`), Respirator (`180 C`), NVG Visor (`260 C`), Vanguard Beret (`boss_destroyer` or `340 C`) | Default, Coins, Achievement-or-Coins |
| `accessories` (4) | Standard Pack (default), Field Medpack (`110 C`), Comms Rig (`190 C`), Bio-Canister (`280 C`) | Default, Coins |

**Zero gameplay stat modifiers** (`damage`, `health`, `armor`, `speed`, `fireRate`, `reload` explicitly disallowed and verified by test).

---

## 8. Save System & Backward Compatibility (`CosmeticSaveManager.js`)

- Dedicated LocalStorage key: `shadow_survival_cosmetics_v1` (`version: 1`).
- **Existing save untouched:** `shadow_survival_save_v1` (coins, weapons, upgrades, achievements, campaigns, settings) and `shadow_survival_mobile_controls_v1` (Phase 15/16 custom controls) remain completely intact.
- **Single currency authority:** All purchases route through `saveManager.spendCoins(cost)`. Prevents double purchases, negative balances, buying owned items, or equipping locked items.
- **Achievement unlock persistence:** Equipping an item unlocked via achievement records it in `owned` so it survives reload.
- **Corruption recovery:** `sanitizeCosmeticSave()` recovers cleanly from null, arrays, bad JSON, version mismatches, invalid IDs, or tampered equipped entries without crashing or losing defaults.

---

## 9. Automated Test Results

Command: `npm.cmd run test:core` (exit code `0`)  
Result: **`ALL 56 CORE, PHASE 13, 14, 14.1, 15, 16 & 17 REGRESSION TESTS PASSED.`**

- All 51 prior Core / Phase 13 / 14 / 14.1 / 15 / 16 tests passed intact.
- 5 new Phase 17 test suites passed:
  1. `Phase 17: computeArmoryLayout renders non-overlapping 2-col landscape Armory with all 5 weapons & 3 survivor upgrades`
  2. `Phase 17: MainMenu survivorBtn fits cleanly with zero overlap across viewports`
  3. `Phase 17: CosmeticCatalog contains valid cosmetic-only items and real achievement refs`
  4. `Phase 17: CosmeticSaveManager handles purchase, double-buy guard, equip, achievements, persistence & corruption`
  5. `Phase 17: Appearance spec & source integration checks (Armory no truncation, shared top-down preview)`

---

## 10. Production Build Result

Command: `npm.cmd run build` (exit code `0`, built in `5.67s`)  
Modules transformed: `53`

```text
dist/index.html                    1.76 kB │ gzip:   0.75 kB
dist/bundle/index-CQcrGxfm.css     3.97 kB │ gzip:   1.38 kB
dist/bundle/index-2JbTWcb0.js    337.29 kB │ gzip:  99.07 kB
dist/bundle/phaser-Czz4FBZH.js 1,481.77 kB │ gzip: 339.84 kB
```

Zero build warnings or errors; zero new external dependencies or CDN assets.

---

## 11. Known Limitations & Visual/Device QA Status

- **Live visual browser QA NOT executed in this turn** (no server launched in sandboxed `run_workflow`). Recommend running `npm run preview` to visually spot-check `760×330`, `800×360`, `844×390`, `854×393`, `915×412`, `960×432`, `1280×720`, and `390×844` before release.
- **Physical Android device testing NOT performed.** Verify real touch ergonomics, safe areas, and cosmetic rendering visibility at `1x`–`4x` zoom on hardware.
- **Cosmetic style:** Uses layered vector overlays aligned cleanly over `player_sheet.svg` (no duplicate 768×96 SVG spritesheets required); players always see the exact same top-down silhouette and animations in preview and live gameplay.

---

## 12. Manual Testing Instructions

```bash
npm run test:core
npm run build
npm run preview
git status --short
```

Checklist:
- [ ] Open `Main Menu` → confirm `SURVIVOR` sits cleanly with zero overlap against `SHOP`, `AWARDS`, `SETTINGS`, and bottom stats.
- [ ] Open `ARMORY` on landscape (`800×360`–`960×432`) → confirm 2-column layout, full weapon names, visible `SURVIVOR UPGRADES` on left, visible locked weapon upgrade preview on right, zero full-page scroll.
- [ ] Open `SURVIVOR` (from Main Menu or Armory header) → rotate top-down survivor with `⟲`/`⟳`, preview locked items without spending coins, buy & equip an outfit/headgear/accessory, confirm coin deduction once, reload page and confirm persistence.
- [ ] Enter Survival & Campaign → confirm equipped survivor/outfit/headgear/accessory actually render on the player across animations and `1x`–`4x` camera zoom without changing hitboxes, movement, or shooting.
- [ ] Confirm Phase 15/16 mobile controls, Scope button, desktop `WASD` + `MANUAL`/`AUTO` cursor-targeted shooting all remain intact.
