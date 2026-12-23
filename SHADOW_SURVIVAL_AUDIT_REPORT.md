# SHADOW SURVIVAL — COMPLETE TECHNICAL AUDIT REPORT

**Audit Type:** Read-Only Comprehensive Inspection & Technical Audit  
**Project Root:** `C:\Users\ROSHAN\OneDrive\Desktop\game dev\SHADOW SURVIVAL`  
**Audit Date:** 2026-12-23  
**Source Modifications During Audit:** **NONE** (only this report file was created)  
**Overall Realistic Completion (Verified & Aligned to Spec):** **76%**

---

## 1. Executive Summary

**SHADOW SURVIVAL** is a functioning, buildable 2D top-down zombie survival shooter using **Phaser 3.90.0**, **Vite 6.4.6**, modular ES JavaScript (35 source modules), **74 valid locally generated assets** (54 SVGs + 20 RIFF/WAVE WAVs), `localStorage` persistence, and a dual-mode Web Audio API music/SFX system. Automated core unit tests pass (**9/9**), relative imports are clean (**0 broken**), and the production bundle (`dist/`, 78 files) compiles cleanly.

However, this audit identified **multiple real defects** — led by the user-reported **automatic shooting design mismatch**:

1. **[P0] Automatic shooting does NOT use cursor targeting.** `GameScene.js:585-600` and `ZombieAISystem.js:194-248` (`findAutoAimTarget`) completely ignore mouse/pointer coordinates, lock onto the nearest zombie to the player, fire continuously without cursor intent, and even fall back to occluded enemies behind solid walls (`bestOccluded`).
2. **[P0] Duplicate top-right HUD click handling breaks Mute (and races Mode Badge).** Both `GameScene.onPointerDown` (`L216-238`) and `HUD.js` (`L164-199`, `pointerup`) fire the callbacks — clicking Mute toggles OFF then immediately back ON.
3. **[P0] Per-frame `Image` destroy/recreate leak in `HUD.js:577-580` / `MenuUI.js:490-495`.** `muteBtn.setIcon()` destroys and allocates a new Phaser `Image` **every single frame (60×/sec)**.
4. **[P1] `SpawnManager._sampleZone()` reads `zone.radius` instead of `zone.r`**, causing zombies to spawn at 8 exact single-point pixels instead of across the spawn zone circles.
5. **[P1] `completeMission()` pays full coin rewards infinitely on replay** (`SaveManager.js:318-336`), and **Pause → Main Menu / Full Settings discards all in-run stats & coins** without saving.
6. **[P1] `aimSensitivity` setting and `autoFire` weapon flag are declared/exposed in UI but never wired to gameplay**, and **`PauseScene` calls non-existent `gameScene.applySettings()`**.

All fixes are **targeted and localized** — **no project rewrite is required.**

---

## 2. Project Architecture

- **Pattern:** Scene-based Phaser 3 ES Modules architecture (no React/Vue framework, no backend).
- **Entry Point:** `index.html` → `src/main.js` (`Phaser.AUTO`, `Phaser.Scale.RESIZE`, `activePointers: 3`, 10 registered scenes).
- **Scenes (10):** `BootScene`, `PreloadScene`, `MainMenuScene`, `GameScene`, `PauseScene`, `GameOverScene`, `CampaignScene`, `ShopScene`, `SettingsScene`, `AchievementsScene`.
- **Singletons (via `this.registry`):** `saveManager`, `achievementManager`, `audioManager`.
- **Entities (5):** `Player`, `Zombie` (pool: 48), `Boss` (1 active), `Projectile` (pools: 72 player, 40 enemy), `Pickup` (pool: 22).
- **Systems (10):** `WeaponSystem`, `UpgradeSystem`, `WaveManager`, `SpawnManager`, `BossManager`, `ZombieAISystem`, `CollisionSystem`, `SaveManager`, `AchievementManager`, `AudioManager`.
- **Maps (3 + manager):** `AbandonedCity`, `DarkForest`, `MilitaryOutpost`, `MapManager`.
- **UI (3):** `MenuUI`, `HUD`, `VirtualJoystick`.
- **Utils (1):** `src/utils/math.js`.

---

## 3. Workspace Inspection

| Item | Verified Result |
|---|---|
| Project root | `C:\Users\ROSHAN\OneDrive\Desktop\game dev\SHADOW SURVIVAL` |
| Package name / version | `shadow-survival` `1.0.0` (`"type": "module"`) |
| `phaser` (spec / installed) | `^3.87.0` / **`3.90.0`** |
| `vite` (spec / installed) | `^6.1.0` / **`6.4.6`** |
| Runtime | Node.js `v24.13.1`, npm `11.8.0`, Python `3.14` |
| Dependencies | Only `phaser` (runtime) and `vite` (dev) — zero bloat |
| Scripts (`package.json`) | `dev` (`vite`), `build` (`vite build`), `preview` (`vite preview --port 4174`), `test:core` (`node tests/run-tests.mjs`) |
| Config files | `index.html`, `vite.config.js` (`base: './'`, `outDir: 'dist'`, `assetsDir: 'bundle'`, manual `phaser` chunk, `server.port: 5174`, `preview.port: 4174`), `src/config.js`, `src/styles/main.css` |
| Non-`node_modules` file count | **200 files** (47 project/src/doc/script/test + 74 `public/assets/` + 78 `dist/` + `package-lock.json` included) |
| `src/**/*.js` count | **35 files** |
| Broken relative imports | **0** (scanned all 35 `src/*.js` files) |
| `public/assets/` breakdown | `audio` (20 WAV), `bosses` (3 SVG), `effects` (2 SVG), `environments` (8 SVG), `maps` (3 SVG), `pickups` (6 SVG), `player` (1 SVG), `projectiles` (2 SVG), `ui` (19 SVG), `weapons` (5 SVG), `zombies` (5 SVG) = **74 files** |
| `tests/` | `tests/run-tests.mjs` (1 file, 9 unit tests) |
| Documentation files | `README.md`, `ASSET_CREDITS.md`, `PROJECT_STATUS.md`, `FINAL_REPORT.md`, `docs/ARCHITECTURE.md` |
| Git status | **Not a Git repository** (`fatal: not a git repository` in both `SHADOW SURVIVAL` and parent workspace; `.git` absent) |

### Structural Issues Identified
- **No Git version control initialized** (requested in tech stack).
- **Unused/dead code & assets:**
  - `SpawnManager.pickZombieType()` (`src/systems/SpawnManager.js:141-176`) — unused (`WaveManager.pickEnemyType()` is called instead).
  - `MapManager.getRandomSpawnPoint()` (`src/maps/MapManager.js:203`) — unused (`SpawnManager.getSpawnPoint()` is called instead).
  - `proj_bullet.svg` & `proj_toxic.svg` — loaded in `PreloadScene.js:30-31` but never rendered (`Projectile.js` uses `Graphics`).
  - `icon_favicon` — loaded inside Phaser (`PreloadScene.js:72`) though only used by `index.html:18`.
  - All 9 `*_raw` sprite sheet images stay cached in Phaser `TextureManager` after `addSpriteSheet()`.
  - `WEAPONS[i].autoFire` (`src/config.js`) — copied by `UpgradeSystem.js:102`, never read.
  - `settings.aimSensitivity` (`src/config.js:473`, `SettingsScene.js:324-335`) — persisted and displayed, never read.
- **Missing files / placeholders:** No broken imports or stubbed scenes; however `plague` boss lacks the spore pool hazard noted in `config.js:285`, and `obs_crate` / `obs_log` alias mismatched prop SVGs (`prop_building` / `prop_barricade`).
- **Environment blocker:** `powershell` is not on `%PATH%` in this Windows setup, causing `run_command` to fail. All shell inspections/tests used `run_workflow` (Python 3.14 + Node).

---

## 4. Multi-Agent Contribution Audit

| Agent / Role | Launched? | Status | Files Created / Modified | Parallel? | Conflicts / Notes |
|---|---|---|---|---|---|
| **Lead Orchestrator** | Active | Completed initial build & this audit | `package.json`, `vite.config.js`, `index.html`, `src/styles/main.css`, `src/config.js`, `src/main.js`, `src/scenes/GameScene.js`, `tests/run-tests.mjs`, docs, `MapManager.js` & `AudioManager.js` patches | Yes | Fixed 4 cross-agent mismatches spotted by Agent D; introduced duplicate top-right HUD hit-test in late patch |
| **Agent A (`self`) — Art, Animation & Audio** | Yes | Completed | `scripts/generate-assets.mjs`, `scripts/generate-audio.mjs`, `public/assets/**` (74 files) | Yes | Used procedural SVGs/WAVs because `image-generator` returned HTTP 503 |
| **Agent B (`self`) — Systems & Maps** | Yes | Completed | `src/utils/math.js`, `src/systems/{Save,Achievement,Weapon,Upgrade,Audio,Wave}Manager*.js`, `src/maps/{AbandonedCity,DarkForest,MilitaryOutpost,MapManager}.js` | Yes | Used `obs_*` texture keys (Lead added `TEXTURE_ALIASES`); `AudioManager` had alias/throttle/fallback mismatches |
| **Agent C (`self`) — Entities & Zombie AI** | Yes | Completed | `src/entities/{Player,Zombie,Boss,Projectile,Pickup}.js`, `src/systems/{ZombieAI,Collision,Spawn,Boss}Manager/System.js` | Yes | `SpawnManager` checked `zone.radius` instead of `zone.r`; `findAutoAimTarget` used nearest-enemy instead of cursor-targeting |
| **Agent D (`self`) — UI & Progression Scenes** | Yes | Completed | `src/ui/{MenuUI,HUD,VirtualJoystick}.js`, 9 scenes (`Boot`, `Preload`, `MainMenu`, `Pause`, `GameOver`, `Campaign`, `Shop`, `Settings`, `Achievements`) | Yes | Spotted 4 real integration bugs in `GameScene.js`; left `maskGfx` leak & `muteBtn.setIcon()` per-frame recreate |
| **QA Browser Tester (`browser`)** | Yes | Completed | None (read-only live browser passes on `:4174`) | Post-build | Verified 0 console errors & caught desktop false touch detection, Achievements scroll cut-off, top-right badge issue |
| **Audit Research Agents (2× `research`)** | Yes (this audit) | Completed | None (read-only deep code audits) | Yes | Uncovered exact auto-shoot root cause + all bugs listed below |

*(Note: During initial build, 4 specialized `self` subagents covered the 9 requested roles cleanly with strict non-overlapping file ownership. No duplicate implementations occurred.)*

---

## 5. Implemented Feature Inventory

| Feature | Status | Primary Source Files | Verification Method |
|---|---|---|---|
| Project foundation (Vite + Phaser 3) | **COMPLETE AND VERIFIED** | `package.json`, `vite.config.js`, `src/main.js` | Build + Browser + Tree scan |
| 10 Phaser scenes & transitions | **COMPLETE AND VERIFIED** | `src/scenes/*.js` | Browser QA + Code review |
| 5 distinct weapons & upgrades | **COMPLETE AND VERIFIED** | `src/config.js`, `WeaponSystem.js`, `UpgradeSystem.js`, `ShopScene.js` | Unit tests + Browser QA (`Shop` purchase) |
| 5 zombie enemy types | **IMPLEMENTED BUT NOT VERIFIED** (runtime mix) | `src/config.js`, `Zombie.js`, `ZombieAISystem.js` | Code review (Wave 1/2 tested live; Wave 3–5 types inspected only) |
| 3 boss encounters | **PARTIALLY IMPLEMENTED** | `Boss.js`, `BossManager.js`, `config.js` | Code review (`plague` spore pool missing; telegraph over-projection; not live-played to wave 5) |
| 3 playable maps | **PARTIALLY IMPLEMENTED** | `src/maps/*.js` | `DarkForest` verified live; `City`/`Military` unit-tested & code-reviewed (prop alias mismatch) |
| Survival Mode | **COMPLETE AND VERIFIED** | `GameScene.js`, `WaveManager.js`, `MainMenuScene.js` | Browser QA (`DarkForest` run + death + retry) |
| Campaign Mode (6 missions) | **IMPLEMENTED BUT NOT VERIFIED** (UI verified, gameplay clear untested) | `CampaignScene.js`, `WaveManager.js`, `SaveManager.js` | UI verified live; `completeMission` duplicate payout bug found |
| Shop & Armory | **COMPLETE AND VERIFIED** | `ShopScene.js`, `SaveManager.js`, `UpgradeSystem.js` | Unit test + live purchase (`120 → 50` coins) |
| Inventory & quick slots `[1]-[5]` | **PARTIALLY IMPLEMENTED** | `WeaponSystem.js`, `HUD.js`, `GameScene.js` | Rendered live; desktop click-through fires weapon |
| Manual Shooting | **PARTIALLY IMPLEMENTED** | `GameScene.js:244-253, 601-606` | Live firing verified; `pointerupoutside`/`blur` stuck-fire bug |
| Automatic Shooting | **BROKEN** (wrong behavior vs spec) | `GameScene.js:585-600`, `ZombieAISystem.js:194-248` | Code inspection + prior live auto-shoot observation |
| Achievements (11) | **COMPLETE AND VERIFIED** | `AchievementManager.js`, `AchievementsScene.js` | Unit test + Browser QA (`1/11` live unlock, all 11 visible) |
| Settings & Reset confirmation | **PARTIALLY IMPLEMENTED** | `SettingsScene.js`, `PauseScene.js` | UI & Cancel modal verified; `aimSensitivity` unused, short-screen overlap, Pause `applySettings` missing |
| LocalStorage persistence | **COMPLETE AND VERIFIED** | `SaveManager.js` | Unit tests (corrupt/null/reset) + live reload persistence |
| Audio (20 WAV + Web Audio music) | **PARTIALLY IMPLEMENTED** | `AudioManager.js`, `public/assets/audio/*.wav` | WAV headers verified; throttle/fallback key mismatch & Mute double-toggle bug |
| Mobile controls | **IMPLEMENTED BUT NOT VERIFIED** (on real device) | `VirtualJoystick.js`, `MenuUI.js` | `390×844` Menu verified live; missing `pointercancel`, no physical touch test |
| Git repository | **NOT IMPLEMENTED** | Root directory | `git status` exit 128 |

---

## 6. Gameplay System Audit

### Player System
- **Movement (`WASD` / Arrows / Joystick):** `Player.update()` (`src/entities/Player.js:127-216`) clamps `dt`, normalizes diagonal input, moves at `baseSpeed * moveSpeedMult`, resolves obstacles via single-pass `circleRectResolve`. **Status:** COMPLETE AND VERIFIED (desktop WASD tested live).
- **Animation & Rotation:** Faces `aimAngle`, plays `player_idle`, `player_walk`, `player_shoot`, `player_reload`, `player_hurt`, `player_death`. **Status:** IMPLEMENTED AND VERIFIED (walk/aim tested live).
- **Health, Shield & Damage:** `Player.takeDamage()` (`L295-320`) returns `{ applied, damage, blocked, died }`. Shield burst FX only runs on zombie melee (`GameScene.js:658-660`), **missing** on boss melee/shockwave (`L667-685`) and enemy projectiles (`L754-759`). **Status:** PARTIALLY IMPLEMENTED.
- **Death & Retry:** Transitions to `GameOverScene` after `650 ms` delay (`GameScene.js:511-532`); `RETRY` restarts `GameScene`. **Status:** COMPLETE AND VERIFIED.
- **Respawn mid-run:** **NOT APPLICABLE** (permadeath per survival/mission run).

### Combat System
- **Projectile Generation & Movement:** Pooled (`72` player, `40` enemy) in `src/entities/Projectile.js`. **Status:** PARTIALLY IMPLEMENTED (draws via `Graphics` instead of preloaded SVGs; silent pellet drop when pool full).
- **Collision Detection:** Obstacles use swept `lineIntersectsRect(prevX, prevY, x, y, o)` (`GameScene.js:703, 746`), **but enemy/boss/player hits use point-vs-circle `circlesOverlap`** (`L712, 727, 752`). Fast sniper bullets (`1520 px/s`, `76 px/frame` at `dtMs=50`) can tunnel through Runners (`radius 17`). Obstacle check runs before enemy check, so a bullet crossing both in one tick hits the wall first. **Status:** PARTIALLY IMPLEMENTED.
- **Fire Rate / Reload / Ammo:** Managed by `WeaponSystem.js` (`L136-214`). Auto-reloads when magazine empties and reserve remains. `'empty'` SFX is unreachable because `GameScene.js:613` checks `this.weaponSys.canFire()` before calling `_fireActiveWeapon()`. **Status:** PARTIALLY IMPLEMENTED.
- **Weapon Switching:** Keys `1`–`5`, `Q`, mouse wheel, HUD slot click, mobile `SWAP`. Cancels active reload silently; only HUD slot click plays SFX; clicking desktop slot fires a shot first via `GameScene.onPointerDown`. **Status:** PARTIALLY IMPLEMENTED.

---

## 7. Critical Shooting System Investigation

### Where Shooting Mode Is Controlled
- Default config: `src/config.js:472` (`shootingMode: 'manual'`).
- Sanitization/persistence: `src/systems/SaveManager.js:62-67`.
- Toggled in: `GameScene._toggleShootingMode()` (`L256-271`), `GameScene` `KeyT` handler (`L199-206`, duplicates logic without debounce/banner), `PauseScene` (`L148-173`, calls non-existent `gameScene.applySettings()`), `SettingsScene` (`L290-319`).

### Where Mouse Coordinates, Aiming, and Firing Occur
- **Manual mode (`GameScene.js:601-606`):** Reads `this.input.activePointer` → `this.cameras.main.getWorldPoint(pointer.x, pointer.y)` → `angleBetween(pPos.x, pPos.y, worldPt.x, worldPt.y)`; fires via `wantsFire = this.mouseDown || this.joystick.isFirePressed()`.
- **Auto mode (`GameScene.js:585-600`):** Calls `findAutoAimTarget(pPos, this.zombies, activeBoss, activeStats?.range || 760, this.obstacles)` — **never passes or reads pointer coordinates!**
- **Background timer check:** **No** timer/interval fires weapons; all firing happens inside `GameScene.update()`.

---

## 8. Root Cause of Incorrect Automatic Shooting

The current implementation intentionally (by old spec) built **proximity auto-aim + auto-fire**, NOT **cursor-targeted automatic fire**.

**Exact code responsible:**

1. **`src/scenes/GameScene.js:585-600`:**
   ```js
   if (isAuto) {
     const target = findAutoAimTarget(
       pPos,
       this.zombies,
       activeBoss,
       activeStats?.range || 760,
       this.obstacles
     );
     this.autoTarget = target;
     if (target) {
       aimAngle = angleBetween(pPos.x, pPos.y, target.x, target.y);
       wantsFire = true;
       this.aimGfx.lineStyle(2, COLORS.green, 0.72);
       this.aimGfx.strokeCircle(target.x, target.y, (target.isBoss ? 52 : 28));
     }
   }
   ```
   - Ignores the cursor completely.
   - Overrides `aimAngle` toward `target`.
   - Sets `wantsFire = true` whenever any enemy exists in range.

2. **`src/systems/ZombieAISystem.js:194-248` (`findAutoAimTarget`):**
   - Selects the closest enemy to `playerPos` within `maxRange`.
   - Has no `cursorWorldPos` argument.
   - Falls back to `bestOccluded` (`L247`), so it locks onto and wastes ammo shooting into walls when no enemy has line-of-sight!

**Secondary Input Bugs Found Alongside It:**
- `this.mouseDown` is only cleared on `pointerup` (`GameScene.js:252-253`) — missing `pointerupoutside` & `window.blur` (stuck firing if LMB released outside canvas).
- `this.mouseDown` is NOT cleared when toggling between `manual` and `auto`.
- Duplicate top-right HUD hit-tests (`GameScene.js:216-238` on `pointerdown` + `HUD.js:164-199` on `pointerup`) break Mute (double-toggles) and race Mode Badge (double-toggles if click held `>180ms`).
- Bottom-left weapon quick-slots `[1]-[5]` aren't excluded from `GameScene.onPointerDown`, so switching by click fires a bullet.

---

## 9. Correct Shooting Behavior Specification & Test Matrix

### Required Behavior (Target Fix — Not Yet Applied)
- **Desktop AUTO mode (Cursor-Targeted Auto-Fire):**
  1. Always compute `worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y)` and aim toward `worldPt`.
  2. Check active enemies (`zombies` + `boss`) for whether `worldPt` lies within the enemy's circle hitbox plus a forgiving hover tolerance (e.g., `entity.radius + 16 px` world units) AND within weapon `range` AND passing `hasLineOfSight(pPos.x, pPos.y, entity.x, entity.y, obstacles)`.
  3. Set `wantsFire = Boolean(hoveredTarget)` — **no click required.**
  4. If multiple enemies overlap under the cursor, prefer the closest one to `worldPt` (tie-break closest to `playerPos`).
  5. Moving cursor off enemies, killing target, occluded wall, empty mag, or reloading → stops firing immediately.
- **Desktop MANUAL mode:** Aim at `worldPt`; fire only while LMB held (`mouseDown === true`); clear `mouseDown` on `pointerup`, `pointerupoutside`, and `blur`.
- **Mobile equivalent:** Keep touch joystick for movement; in `AUTO`, allow dragging/holding right thumb to place a crosshair reticle or keep an explicit **tap-to-lock** target mode separate from desktop cursor logic.

### Test Matrix — Current Code vs Required Behavior

| Situation | Current AUTO | Required AUTO | Current MANUAL | Required MANUAL |
|---|---|---|---|---|
| Cursor over zombie, no click | Fires at **nearest** zombie to player (wrong target if cursor on another) | **Fires** at cursor-targeted zombie | Does not fire | Does not fire |
| Cursor away from enemies | **FAIL: Fires at nearest zombie** | **Does not fire** | Does not fire | Does not fire |
| Cursor over zombie, left click held | Fires at nearest zombie; leaves `mouseDown` stale | **Fires** | Fires | Fires |
| Cursor moves between zombies | **FAIL: Ignores cursor** | **Fires only over valid zombies** | Fires only while clicking | Fires only while clicking |
| Zombie approaches, cursor idle | **FAIL: Snaps & fires automatically** | **Does not fire** | Does not fire | Does not fire |
| No ammunition | Does not fire (no `'empty'` SFX) | Does not fire (+ throttled `'empty'` SFX) | Does not fire (no `'empty'` SFX) | Does not fire (+ throttled `'empty'` SFX) |
| Weapon reloading | Does not fire | Does not fire | Does not fire | Does not fire |

### Minimal Targeted Fix (Recommended — ~35 lines across 2 files)
1. Replace `findAutoAimTarget` call in `GameScene.js:585-600` with a new helper `findCursorTarget(worldPt, pPos, zombies, boss, maxRange, obstacles, hoverPadding = 16)` in `ZombieAISystem.js` (checking `hasLineOfSight` strictly — **no `bestOccluded` fallback**).
2. Remove the duplicate top-right hit-tests from `GameScene.js:216-238`, route `KeyT` through `_toggleShootingMode()`, clear `this.mouseDown = false` on mode switch / `pointerupoutside` / `window.blur`, exclude `[1]-[5]` slot bounds from `onPointerDown`, and trigger throttled `'empty'` SFX when `wantsFire` with empty mag.

---

## 10. Weapon System Audit

| Weapon | Cost | Damage | Pellets | Fire Rate (ms / RPM) | Mag | Reserve | Reload (ms) | Spread | Pierce | Speed | Range | `autoFire` Flag |
|---|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|---:|---|
| `M9 PISTOL` | 0 | 26 | 1 | 260 / 231 | 12 | ∞ | 1150 | 2.5° | 1 | 980 | 760 | `false` |
| `M870 SHOTGUN` | 220 | 20 | 6 (120 max) | 680 / 88 | 6 | 48 | 1650 | 18° | 1 | 840 | 420 | `false` |
| `AK-47 RIFLE` | 420 | 32 | 1 | 135 / 444 | 30 | 150 | 1500 | 4.5° | 1 | 1080 | 860 | `true` |
| `M24 SNIPER` | 680 | 145 | 1 | 880 / 68 | 5 | 35 | 1900 | 0.6° | 3 | 1520 | 1200 | `false` |
| `M249 HMG` | 980 | 30 | 1 | 92 / 652 | 75 | 225 | 2450 | 7.5° | 1 | 1020 | 820 | `true` |

- **Genuinely distinct?** **Yes** — pellet count, pierce, speed, range, reload, shake, muzzle scale, tracer length/color, and sound all differ.
- **Broken/unused weapon mechanics:**
  - `autoFire` is unused (all weapons fire continuously while holding click).
  - Shotgun adds hardcoded `±2.29°` pellet jitter (`GameScene.js:390-392`) regardless of Accuracy upgrade level.
  - Pool exhaustion silently drops pellets while consuming ammo.
  - Uncancelled muzzle-flash `delayedCall(45)` can prematurely hide newer rapid-fire flashes.
  - Switching via keys/wheel/mobile swap plays no SFX.

---

## 11. Zombie AI & Boss Audit

| Enemy | HP | Speed | Dmg | Range | Cooldown | Radius | Coins | Score | Sheet |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `Walker` | 65 | 98 | 11 | 44 | 950 ms | 20 | 10 | 25 | `576×96` (6 fr) |
| `Runner` | 42 | 178 | 9 | 40 | 680 ms | 17 | 14 | 38 | `576×96` (6 fr) |
| `Tank` | 240 | 72 | 24 | 54 | 1350 ms | 28 | 28 | 85 | `576×96` (6 fr) |
| `Toxic Spitter` | 88 | 88 | 14 | 340 (ranged) | 2250 ms | 20 | 22 | 65 | `576×96` (6 fr) |
| `Elite Stalker` | 165 | 134 | 18 | 48 | 820 ms | 23 | 36 | 110 | `576×96` (6 fr) |
| `IRON BUTCHER` (Boss) | 1050 | 96 | 26 | Charge | 2500 ms | 42 | 180 | 550 | `864×144` (6 fr) |
| `PLAGUE LORD` (Boss) | 1450 | 86 | 22 | 8-orb ring | 2200 ms | 44 | 260 | 800 | `864×144` (6 fr) |
| `OMEGA SUBJECT-09` (Boss) | 2100 | 106 | 32 | Hybrid + summon | 2100 ms | 48 | 400 | 1200 | `864×144` (6 fr) |

**AI & Boss Bugs Found:**
- **Global infinite detection range** (`ZombieAISystem.js:29-34`): every spawned zombie always chases the player map-wide.
- **No zombie-vs-boss or zombie-vs-player separation** (only zombie-vs-zombie `O(N²)`).
- **`toxic` `strafeDir` never flips** on walls, and unstuck recovery is disabled when `distToPlayer <= 220` (`ZombieAISystem.js:134`).
- **Knockback integrated after collision resolution** (`Zombie.js:181-186`), letting zombies clip into walls for 1 frame.
- **`*_death` and `boss_*_death` animations never play** because `deactivate()` hides sprites immediately upon death.
- **`butcher` telegraph line draws `360 px` vs `~255 px` actual charge**; **`juggernaut` draws `270 px` vs `~183 px` actual charge**.
- **`plague` spore pool** described in `config.js:285` is **not implemented**.
- **Boss shockwave** ignores obstacles/LOS and renders no expanding ring visual.
- **Undeclared `this._contactCooldown`** on `Boss.js:323-332` is never reset on respawn.
- **Boss HP scaling** omits `mapDef.difficultyMult` (`GameScene.js:629`).
- **Summoned walkers** bypass `WaveManager` tracking, inflate `killsInWave`, and survive into intermission/next wave when the boss dies; **no active-summon cap** inside pool of 48.
- **HUD double-counts active boss** as `2 INFECTED LEFT` (`GameScene.js:803` + `WaveManager.js:222-224`).

---

## 12. Maps & Environment Audit

All 3 maps are **real playable top-down arenas** (`1920×1280`, `padding: 64`, player spawn `{960, 640}`, 8 spawn zones each, solid bullet-blocking obstacles with `>=152px` corridors):
- `AbandonedCity.js`: 12 obstacles, 9 decor, 5 lights (2 flicker), fog `0.22`.
- `DarkForest.js`: 14 obstacles, 8 decor, 5 lights (3 flicker), fog `0.36`.
- `MilitaryOutpost.js`: 12 obstacles, 7 decor, 5 lights (2 flicker), fog `0.26`.

**Bugs Found:**
1. **`SpawnManager._sampleZone()` (`L36-46`) checks `zone.radius` instead of `zone.r`**, causing enemies to spawn on 8 exact points instead of inside the zone circles.
2. **Prop SVG mismatch (`MapManager.js:36, 39`):** `obs_crate` aliases `prop_building` (building roof + AC unit tinted brown) and `obs_log` aliases `prop_barricade` (concrete highway jersey barrier tinted brown).
3. **Doubled shadows:** SVGs bake drop shadows while `MapManager.js:111-114` also draws rectangular shadows underneath.
4. **`MapManager.update()` (`L216-224`) ignores `reducedEffects`** for flickering lights.
5. **`CollisionSystem.hasLineOfSight()` checks `solid !== false` while bullets check `blocksBullets`.**

---

## 13. UI & UX Audit

- **All 10 scenes exist and wire real actions** (no fake placeholder buttons).
- **Bugs Found:**
  - **`HUD.js:577-580` / `MenuUI.js:490-495`:** Destroys and recreates Mute `Image` **every frame**.
  - **`GameScene.js:216-238` + `HUD.js:164-199`:** Duplicate `pointerdown`/`pointerup` handlers break Mute and race Mode Badge.
  - **`SettingsScene.js:324-335`:** `AIM SENSITIVITY` slider saves to storage but has zero effect. On short viewports (`h <= ~520px`), `resetBtn` overlaps `REDUCED VISUAL EFFECTS`.
  - **`PauseScene.js:155-158, 223-226`:** Calls non-existent `gameScene.applySettings()`; `FULL SETTINGS` terminates the paused run without saving or warning.
  - **`CampaignScene.js`, `ShopScene.js`, `AchievementsScene.js`:** `maskGfx` is created without cleanup (leaks on resize/shutdown); `GeometryMask` does NOT block clicks on scrolled items hidden behind the header/tabs; drag-scrolling doesn't suppress button `pointerup`.
  - **`HUD.showBanner()` (`L369`):** Previous `delayedCall` not cancelled when showing a newer banner.
  - **`GameOverScene.js`:** `VISIT ARMORY` button hides silently on short/award screens; no keyboard Retry shortcut.

---

## 14. Art, Animation & Audio Audit

### Assets & Animations
- **54 / 54 SVGs verified valid** (non-zero, valid width/height & `</svg>` closing tag).
- **Exact sheet dimensions verified:** `player_sheet.svg` (`768×96`, 8 fr), all 5 `zombie_*_sheet.svg` (`576×96`, 6 fr), all 3 `boss_*_sheet.svg` (`864×144`, 6 fr) — all match `PreloadScene.js` and `registerEntityAnimations()`.
- **All assets are original procedural vector SVGs / synthesized WAVs** (no raster/AI images because `image-generator` returned HTTP 503).
- **`ASSET_CREDITS.md` note:** Accurately documents procedural generation, MIT/CC0-compatible license, and open-source packages (`phaser`, `vite`). Could add per-version exact numbers (`3.90.0`, `6.4.6`) and repo URLs for the generator scripts.

### Audio
- **20 / 20 WAVs verified valid** (`RIFF`/`WAVE` headers, non-zero).
- **Every `playSfx()` call resolves** via `SFX_LIST` or `SFX_ALIASES`.
- **Bugs Found:**
  1. `SFX_THROTTLE_MS` keys aliases (`player_hit`, `pickup`, `coin`) instead of canonical names (`player_hurt`, `pickup_health`, `pickup_ammo`, `pickup_generic`) → **player hurt & pickups unthrottled**.
  2. `_playSynthFallback(name)` switches on unaliased aliases → if WAVs fail, 9 SFX play a generic `440→300 Hz` beep.
  3. HUD Mute toggle overwrites separate `musicEnabled` / `sfxEnabled` preferences and double-toggles per click.
  4. `AudioManager.destroy()` is not bound to `beforeunload`.

---

## 15. Save System & Progression Audit

- Validated `localStorage` key `'shadow_survival_save_v1'` with safe JSON parsing, `safeNonNegInt`/`safeNonNegFloat`, allowlisted IDs, upgrade level clamping, `'pistol'` always unlocked, settings preserved on `resetProgress()`.
- **Bugs Found:**
  1. **`completeMission()` (`SaveManager.js:318-336`) pays full coin reward infinitely on every replay.**
  2. **Abandoning a run via Pause → Main Menu / Restart / Full Settings loses all in-run kills, coins, bosses, time, and score** (never calls `recordRun()`).

---

## 16. Desktop & Mobile Control Audit

- **Desktop:** `WASD`/Arrows, mouse aim, LMB fire, `R` reload, `1`–`5`/`Q`/wheel switch, `T` toggle mode, `ESC`/`P` pause. *Verified live:* movement, aiming, manual firing, `[1]–[5]` visibility, Pause/Resume. *Code issues:* `pointerupoutside`/`blur` stuck firing, `[1]–[5]` click fires bullet, `MUTE` double-toggle, `AUTO` ignores cursor.
- **Mobile:** `VirtualJoystick` (`getMoveVector`, `FIRE`, `RLD`, `SWAP`) shown when `pointer: coarse` or `width < 780`. *Code issues:* inconsistent `isTouchDevice` helper (`MenuUI.js` vs `math.js`), missing `pointercancel`/`gameout` handlers, `120ms` `delayedCall` lacks destroyed check, narrow desktop windows (`<780px`) show touch UI, `AUTO` fire button stays tappable, `resize()` snaps thumb to center mid-drag. *Not tested on a physical mobile device.*

---

## 17. Testing & Performance Findings

### Tests Run in This Audit
- **`npm run test:core`:** **9 / 9 PASS** (exit 0) — covers `SaveManager`, `sanitizeSaveData`, `Shop`, `UpgradeSystem`, `WeaponSystem`, `AchievementManager`, `WaveManager`, `math`, and map loading.
- **Static import & asset scan:** **35/35** `src/*.js` scanned (`0` broken imports); **54/54** SVGs valid; **20/20** WAVs valid; **`dist/`** has **78** files.
- **Prior Live Browser QA (referenced, not re-run in this read-only audit):** 0 console errors on Desktop `1280×720` and Mobile Portrait `390×844` (Shop purchase, Campaign UI, Achievements 3×4 fit, Settings & Cancel modal, Dark Forest survival + auto-shoot + death + retry).
- **Missing test coverage:** No automated tests for `ZombieAISystem` (cursor-targeted auto-shoot!), `Boss`, `CollisionSystem`, `SpawnManager`, `AudioManager`, or end-to-end campaign victory.
- **FPS measurements:** **No quantitative FPS/profiling measurements were captured** in this audit.

### Concrete Performance Bottlenecks Found in Code
1. **Per-frame `Image` destroy/recreate** in `HUD.js:577-580` / `MenuUI.js:490-495` (`muteBtn.setIcon()`).
2. **Up to ~180+ `Graphics` clear/redraw calls per frame** (`Projectile` ×112, `Pickup` ×22, `Zombie` HP ×48, `Player` auras ×3, `Boss` ×2, `HUD` panels/slots/vignette).
3. **`lineIntersectsRect` worst-case ~2,200 calls/frame** in late waves + per-frame `.some()` / `.filter()` array allocations.
4. **`maskGfx` leak** on resize/shutdown in `CampaignScene`, `ShopScene`, and `AchievementsScene`.
5. **Blood decals** properly capped at `36`.

---

## 18. Project Completion Scorecard

| # | Category | Completion | Status | Evidence / Remaining Work |
|---|---|---:|---|---|
| 1 | Project foundation | 95% | COMPLETE AND VERIFIED | Clean Vite/Phaser scaffold; missing `.git` repo |
| 2 | Player movement | 90% | COMPLETE AND VERIFIED | Smooth WASD/joystick; single-pass corner collision |
| 3 | Combat system | 72% | PARTIALLY IMPLEMENTED | Tunneling risk, stuck LMB, `'empty'` SFX dead, quick-slot fire-through |
| 4 | Automatic shooting | 25% | BROKEN | Ignores cursor; proximity auto-lock + occluded shots |
| 5 | Manual shooting | 80% | PARTIALLY IMPLEMENTED | Works live; missing `pointerupoutside`/`blur` |
| 6 | Weapon system | 85% | IMPLEMENTED BUT NOT VERIFIED | All 5 weapons distinct; `autoFire` unused, shotgun jitter bug |
| 7 | Zombie AI | 75% | PARTIALLY IMPLEMENTED | Global detect, `zone.r` spawn bug, knockback order, death anim skipped |
| 8 | Wave system | 80% | PARTIALLY IMPLEMENTED | Works; boss double-count, minion wave leak |
| 9 | Boss system | 68% | PARTIALLY IMPLEMENTED | Missing `plague` spore pool, telegraph over-projection, shockwave LOS |
| 10 | Maps | 78% | PARTIALLY IMPLEMENTED | 3 playable maps; `obs_crate`/`obs_log` wrong SVGs, doubled shadows |
| 11 | Shop | 88% | COMPLETE AND VERIFIED | Works & persists; masked input leak behind header |
| 12 | Inventory | 80% | PARTIALLY IMPLEMENTED | `[1]-[5]` slots work; click fires bullet |
| 13 | Progression | 75% | PARTIALLY IMPLEMENTED | `completeMission` infinite payout; mid-run quit loses stats |
| 14 | UI | 78% | PARTIALLY IMPLEMENTED | Strong dark-horror UI; Mute double-toggle, `maskGfx` leak, Pause `applySettings` |
| 15 | Art & animation | 82% | IMPLEMENTED BUT NOT VERIFIED | 54 crisp SVGs, valid slices; death anims skipped, prop mismatches |
| 16 | Audio | 72% | PARTIALLY IMPLEMENTED | 20 WAVs + music; throttle/fallback alias bugs & Mute double-fire |
| 17 | Save system | 85% | COMPLETE AND VERIFIED | Robust validation; `completeMission` replay payout bug |
| 18 | Mobile support | 74% | IMPLEMENTED BUT NOT VERIFIED | Portrait UI verified; missing `pointercancel` & physical device test |
| 19 | Performance | 62% | PARTIALLY IMPLEMENTED | Per-frame `muteBtn` recreate + `Graphics` redraws; FPS unmeasured |
| 20 | Testing | 65% | PARTIALLY IMPLEMENTED | 9/9 unit tests + prior browser pass; missing AI/shooting/boss tests |
| 21 | Production build | 92% | COMPLETE AND VERIFIED | Clean `dist/` (78 files, `52.53 kB` gzip app chunk); not deployed |
| 22 | Documentation | 88% | COMPLETE AND VERIFIED | 5 thorough docs; minor version/link polish in `ASSET_CREDITS.md` |
| — | **OVERALL** | **~76%** | **PLAYABLE — NEEDS P0 FIXES** | Solid core; fix P0 shooting/HUD/perf bugs next |

---

## 19. Prioritized Remaining Work

### P0 — Critical Bugs (Fix First)
1. **Rewrite Auto-Shoot to Cursor-Targeted Auto-Fire** (`GameScene.js:585-600`, `ZombieAISystem.js:194-248`). Add unit tests covering all 7 test-matrix rows. *(Effort: S, ~1 hr)*
2. **Fix Duplicate Top-Right HUD Click Handlers & Mute Double-Toggle** (`GameScene.js:216-238`, `HUD.js:164-199`, `KeyT` routing, separate `mouseDown` clearing on mode switch / `pointerupoutside` / `blur`, exclude `[1]-[5]` slots). *(Effort: S, ~45 min)*
3. **Fix Per-Frame `muteBtn.setIcon()` Destroy/Recreate** (`MenuUI.js:490-495`, `HUD.js:577-580`). *(Effort: XS, ~15 min)*

### P1 — Essential Gameplay & Data Fixes
4. **Fix `SpawnManager._sampleZone()`** to read `zone.r` (`SpawnManager.js:36`). *(Effort: XS, ~10 min)*
5. **Fix `completeMission()` Replay Exploit** (pay once or reduced replay bounty) & **decide/implement Pause mid-run stat saving / confirm dialog before `FULL SETTINGS`**. (`SaveManager.js:318-336`, `PauseScene.js:155-158, 223-226`). *(Effort: S, ~30 min)*
6. **Fix Boss Double-Count (`2 INFECTED LEFT`), Summon Tracking & Wave Clear** (`GameScene.js:803`, `WaveManager.js:187-189, 222-224`, boss `difficultyMult`, summon clearance). *(Effort: S, ~45 min)*
7. **Add Swept Segment-Circle Collision** for player & enemy bullets (`GameScene.js:703-759`, check enemies before walls). *(Effort: S, ~30 min)*
8. **Fix `AudioManager` Throttle & Fallback Aliases** + unreachable `'empty'` SFX. (`AudioManager.js:37-49, 428`, `GameScene.js:613`). *(Effort: XS, ~20 min)*

### P2 — Important Improvements
9. **Fix `PauseScene` → `gameScene.applySettings()`, wire/remove `aimSensitivity` & `autoFire`**, and fix `SettingsScene` short-viewport button overlap. *(Effort: S, ~40 min)*
10. **Fix `obs_crate` / `obs_log` SVG art** (create dedicated crate & fallen log SVGs in `scripts/generate-assets.mjs` instead of tinting `prop_building`/`prop_barricade`). *(Effort: S, ~30 min)*
11. **Boss Telegraph Accuracy, `plague` Spore Pool Hazard & Shockwave Ring/LOS**. (`Boss.js`, `GameScene.js:676-686`). *(Effort: M, ~1.5 hr)*
12. **Clean up `maskGfx` & block masked input hits** in `CampaignScene`, `ShopScene`, `AchievementsScene`. *(Effort: S, ~30 min)*
13. **Switch `Projectile` to preloaded `proj_bullet`/`proj_toxic` sprites** & dirty-check `HUD.update()` graphics redraws. *(Effort: M, ~1 hr)*
14. **Fix Zombie knockback order, `toxic` wall strafe flip, and `VirtualJoystick` `pointercancel`/`gameout`**. *(Effort: S, ~30 min)*

### P3 — Visual Polish & Enhancements
15. Play brief `*_death` / `boss_*_death` corpse fade animations instead of instant hide.
16. Honor `reducedEffects` for flickering map lights (`MapManager.js:216-224`) & cancel previous `HUD.showBanner()` timer.
17. Initialize Git repository (`git init`) + commit baseline cleanly.
18. Add real FPS/performance profiling & Playwright E2E tests covering cursor-targeted auto-shoot, boss fights, and campaign clear.

---

## 20. Recommended Next Development Phase

Execute a focused **Phase 13 — P0/P1 Stabilization Sprint** (no rewrite!):
1. Apply **P0 items 1–3** (cursor-targeted auto-fire + HUD input cleanup + `setIcon` leak fix).
2. Apply **P1 items 4–8** (`zone.r`, mission payout, boss count/summons, swept bullets, audio aliases).
3. Add **7-row shooting matrix tests** + swept collision tests to `tests/run-tests.mjs`.
4. Rebuild `dist/` and run a targeted **live browser QA pass** verifying cursor-over-enemy auto-fire, cursor-away silence, mute toggle, boss spawn/count, and FPS stability.
5. Proceed to P2 polish (dedicated crate/log SVGs, spore pool, `maskGfx` cleanup) and initialize Git before final deployment.
