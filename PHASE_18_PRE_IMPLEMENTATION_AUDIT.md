# SHADOW SURVIVAL — PHASE 18 PRE-IMPLEMENTATION AUDIT
## Survivor Abilities + Wave, Phase & Difficulty Progression

**Audit Type:** Read-Only Inspection & Design Audit (zero source files modified, zero commits/pushes)  
**Project Root:** `SHADOW SURVIVAL` (Phaser `3.90.0`, Vite `6.4.6`, JavaScript ES Modules, LocalStorage)  
**Audit Team:** 3 parallel read-only `research` agents (Character System, Wave/Spawn/Boss Systems, Balance/Weapons/Compatibility) + Lead Systems Architect synthesis

---

## 1. Current Architecture & Source References

| Area | Primary File(s) | Key Functions / Classes |
|---|---|---|
| Cosmetic / Character Definitions | `src/systems/CosmeticCatalog.js` | `COSMETIC_CATEGORIES`, `COSMETIC_CATALOG` (`characters`, `outfits`, `headgear`, `accessories`), `getDefaultEquipped`, `getDefaultOwned`, `isAchievementUnlockMet` |
| Cosmetic Persistence | `src/systems/CosmeticSaveManager.js` | `COSMETIC_STORAGE_KEY = 'shadow_survival_cosmetics_v1'`, `sanitizeCosmeticSave`, `CosmeticSaveManager` (`purchaseItem`, `equipItem`, `isOwned`, `getItemState`) |
| Appearance Rendering | `src/systems/SurvivorAppearanceSystem.js` | `getAppearanceRenderSpec`, `drawBackCosmetic`, `drawTopCosmetic`, `createCosmeticLayers` |
| Customization UI | `src/scenes/SurvivorCustomizationScene.js` | `previewSelection`, `_handlePurchase`, `_handleEquip`, `_notifyGameScene` |
| Player Entity | `src/entities/Player.js` | `constructor`, `setAppearance`, `update`, `takeDamage`, `heal`, `grantBuff`, `getDamageMultiplier`, `getSpeedMultiplier`, `hasShield`, `reset` |
| Weapon & Upgrade Math | `src/systems/WeaponSystem.js`, `src/systems/UpgradeSystem.js` | `init`, `refreshStats`, `consumeShot`, `startReload`, `addAmmoPercent`, `computeWeaponStats`, `getPlayerBonusStats` |
| Wave & Boss Systems | `src/systems/WaveManager.js`, `src/systems/SpawnManager.js`, `src/systems/BossManager.js` | `_computeWaveSize`, `_beginNextWave`, `pickEnemyType`, `update`, `_sampleZone`, `pickZombieType` (unused!) |
| Enemies & Bosses | `src/entities/Zombie.js`, `src/entities/Boss.js`, `src/systems/ZombieAISystem.js` | `spawn`, `takeDamage`, `update`, `charge` / `spit_ring` / `hybrid` patterns |
| Main Gameplay Loop | `src/scenes/GameScene.js` | Pools, `_fireActiveWeapon`, `_handleZombieKilled`, `_handleBossKilled`, `_endRun`, `commitRunProgress`, pickup loop, HUD update |
| Saves, Controls & Zoom | `src/systems/SaveManager.js`, `src/systems/CameraZoomSystem.js`, `src/systems/TwinStickInput.js`, `src/systems/MobileControlsConfig.js` | `shadow_survival_save_v1`, `shadow_survival_mobile_controls_v1`, `CameraZoomController` (`1x`–`4x`) |
| Config & Maps | `src/config.js`, `src/maps/AbandonedCity.js`, `src/maps/DarkForest.js`, `src/maps/MilitaryOutpost.js` | `WORLD`, `WEAPONS`, `PLAYER_UPGRADES`, `ZOMBIE_TYPES`, `BOSS_TYPES`, `MAPS`, `CAMPAIGN_MISSIONS`, `PICKUPS`, `ACHIEVEMENTS` |

---

## 2. Existing Character System Findings

All 4 characters (`src/systems/CosmeticCatalog.js:14–63`) are currently **purely cosmetic** (only `baseTint` + `characterAccent` apply to `player_sheet` in `SurvivorAppearanceSystem.js:176–192`; zero geometry overlays, zero gameplay modifiers).

| ID | Display Name | Cost | Unlock Rule | `baseTint` | Accent |
|---|---|---|---|---|---|
| `default` | `FIELD SURVIVOR` | `0` | Default owned | `0xffffff` | `0x7c8b68` |
| `soldier` | `TACTICAL SOLDIER` | `180` | Coins (`180`) | `0xb8cbe0` | `0x4dabf7` |
| `scout` | `DESERT SCOUT` | `260` | Coins (`260`) | `0xe2cda0` | `0xf08c00` |
| `operative` | `NIGHT OPERATIVE` | `420` | `zombie_hunter` (50 kills) **or** `420` coins | `0x8c96a8` | `0xff4d4d` |

- **Purchase & Equip:** `SurvivorCustomizationScene._handlePurchase()` delegates coin checks/deduction strictly to `SaveManager.spendCoins()` (`CosmeticSaveManager.js:204–233`). Equipping calls `equipItem()` (`lines 235–259`) and pushes live visual updates to `GameScene.player.setAppearance()`.
- **Persistence:** Isolated under `shadow_survival_cosmetics_v1` (`version: 1`). **Important:** `sanitizeCosmeticSave()` (`lines 47–49`) resets to defaults if `raw.version !== 1` — keep character abilities **code-side keyed by character ID** so zero save migration is required and existing purchases stay 100% intact.
- **Hardcoded Copy to Update Later:** `SurvivorCustomizationScene.js:166–167, 170, 184, 805` currently prints `'COSMETIC ONLY'` / `'ZERO STAT CHANGES'` for all categories; only `outfits`, `headgear`, and `accessories` should keep that label once characters become playable classes.
- **Existing `Player` & `GameScene` Gaps for Abilities:**
  - `WeaponSystem.init/refreshStats()` and `UpgradeSystem.computeWeaponStats()` accept **no** character modifier object.
  - `Player.getDamageMultiplier()` (`Player.js:382–384`) is binary (`buffs.damage > 0 ? 2.0 : 1.0`).
  - `Player.grantBuff()` (`lines 372–376`) and `Player.heal()` (`lines 365–370`) have no duration/heal multipliers.
  - `Player.takeDamage()` (`lines 334–363`) hardcodes `invulnTimerMs = 280` (`line 351`), and **only zombie melee** (`GameScene.js:806`) handles `res.blocked` — boss melee (`line 816`), boss shockwave (`line 827`), and enemy projectiles (`line 947`) currently ignore `res.blocked`.
  - Unbound desktop keys currently available for an optional active skill: **`Space`**, **`Shift`**, **`E`**, **`F`**.

---

## 3. Exact Current Wave Progression & Scaling Formulas

### 3.1 Core Formulas
- **Wave Size** (`WaveManager.js:72–75`):
  ```js
  base = 6 + Math.round(waveNum * 3.8);
  totalInWave = Math.max(5, Math.round(base * (0.85 + difficultyMult * 0.15)));
  ```
  *(Map scaling is tiny: `city 1.000×`, `forest 1.027×`, `military 1.057×`.)*
- **Spawn Interval** (`WaveManager.js:84`): `Math.max(360, 1220 - wave * 85 - (difficultyMult - 1) * 140)` (caps at **`360ms`** on W10 Forest/Military, W11 City).
- **Max Concurrent** (`WaveManager.js:85`): `Math.min(34, 12 + wave * 2)` (caps at **`34`** on W11).
- **Batch Size** (`WaveManager.js:164–169`): **`2`** starting Wave 4 (`1` on W1–W3). Peak theoretical spawn rate: **`5.56 zombies/sec`**.
- **Zombie HP** (`GameScene.js:386`): `round(cfg.hp * (1 + (wave - 1) * 0.14) * difficultyMult)` (**uncapped linear**).
- **Zombie Speed** (`GameScene.js:387`): `cfg.speed * Math.min(1.45, 1 + (wave - 1) * 0.035)` (caps at **`1.45×`** on W14; ignores `difficultyMult`).
- **Zombie & Boss Damage** (`Zombie.js:93`, `Boss.js:101`): **FLAT `1.0×` forever** (zero wave or map scaling!).
- **Boss HP** (`GameScene.js:776`): `round(cfg.hp * (1 + Math.max(0, wave - 3) * 0.12) * difficultyMult)` (**uncapped linear after W3**).
- **Boss Speed** (`Boss.js:100`): **FLAT `1.0×` forever**.
- **Wave Clear Coin Reward** (`WaveManager.js:127–129`): `Math.round((30 + waveNum * 18) * difficultyMult)` (score = `reward * 2`).
- **Intermission** (`WaveManager.js:3, 206–207`): Fixed **`4500ms`** (`4.5s`).
- **Pool Limits** (`GameScene.js:94–97`): `zombies: 48`, `playerBullets: 72`, `enemyBullets: 40`, `pickups: 22`, `bosses: 1`, `MAX_BLOOD_DECALS: 36`, `MAX_ACTIVE_SUMMONS: 6`.

### 3.2 Concrete Progression Table (City, `difficultyMult = 1.0`)

| Wave | Enemies | Interval | Max Alive | Batch | `hpMult` | Walker (65) | Runner (42) | Toxic (88) | Tank (240) | Elite (165) | Survival Boss |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 1 | 10 | 1135ms | 14 | 1 | 1.00× | 65 | 42 | — | — | — | — |
| 2 | 14 | 1050ms | 16 | 1 | 1.14× | 74 | 48 | 100 | — | — | — |
| 3 | 17 | 965ms | 18 | 1 | 1.28× | 83 | 54 | 113 | 307 | — | — |
| 5 | 25 | 795ms | 22 | 2 | 1.56× | 101 | 66 | 137 | 374 | 257 | `butcher` (`1302 HP`) |
| 8 | 36 | 540ms | 28 | 2 | 1.98× | 129 | 83 | 174 | 475 | 327 | — |
| 10 | 44 | 370ms | 32 | 2 | 2.26× | 147 | 95 | 199 | 542 | 373 | `plague` (`2668 HP`) |
| 12 | 52 | 360ms* | 34* | 2 | 2.54× | 165 | 107 | 224 | 610 | 419 | — |
| 15 | 63 | 360ms* | 34* | 2 | 2.96× | 192 | 124 | 260 | 710 | 488 | `juggernaut` (`5124 HP`) |
| 20 | 82 | 360ms* | 34* | 2 | 3.66× | 238 | 154 | 322 | 878 | 604 | `butcher` (`3192 HP`) |

*\*Hard cap reached.*

### 3.3 Current Enemy Mix (`WaveManager.pickEnemyType`, `WaveManager.js:96–125`)
| Wave | `walker` | `runner` | `toxic` | `tank` | `elite` |
|---|---|---|---|---|---|
| 1 | 80% | 20% | — | — | — |
| 2 | 60% | 32% | 8% | — | — |
| 3 | 45% | 27% | 16% | 12% | — |
| 4 | 34% | 24% | 18% | 14% | 10% |
| 5+ | 26% | 22% | 18% | 18% | 16% |

### 3.4 Random Drop Table (`GameScene.js:407–413, 542–548`)
Triggers when `pickupDropCounter >= 7` OR `tank` / `elite` dies (`65%` chance on tank/elite, `42%` on normal):
`health 25% (+35 HP)`, `ammo 25% (+50% reserve)`, `coin 18% (+25 C)`, `damage 12% (2×, 10s)`, `speed 10% (1.38×, 9s)`, `shield 10% (11s)`. Bosses drop guaranteed `health + ammo + coin`.

---

## 4. Identified Problems, Root Causes & Direct Answers to Part C (12 Questions)

1. **What triggers the next wave?** `WaveManager.update()` (`WaveManager.js:150–211`) when `zombiesToSpawn === 0 && active === 0` (normal wave) or `!bossActive && bossDefeated` (boss wave), followed by a fixed `4500ms` intermission.
2. **Are there separate phases?** **No.** `WaveManager.phase` is just a per-wave state machine (`fighting | intermission | boss | victory`). There are no progression tiers, event waves, or boss HP-threshold enrage phases.
3. **How many enemies per wave?** See Section 3.2 table (`10` on W1 up to `82` on W20 in City; uncapped linear).
4. **How do HP and damage change?** HP rises linearly forever (`+14%/wave` zombies, `+12%/wave` bosses after W3); **damage NEVER scales** (`1.0×` flat across all waves and maps).
5. **Does spawn frequency increase?** Yes, down to `360ms` (W10/W11) with batch flipping `1 → 2` at W4 (`5.56/s` ceiling).
6. **New enemy introductions?** W1 `walker`/`runner`, W2 `toxic`, W3 `tank`, W4 `elite`. Static forever from W5+.
7. **When do bosses appear?** Every 5th wave in Survival (`W5 butcher`, `W10 plague`, `W15 juggernaut`, repeating); final wave only in Campaign M2 (`butcher`), M4 (`plague`), M6 (`juggernaut`). Always in an **empty arena** (`active === 0`).
8. **Does difficulty stop increasing?** **Yes, except HP and wave count.** Enemy mix caps W5, batch caps W4, interval caps W10/11, max concurrent caps W11, speed caps W14, damage/boss-speed/boss-mechanics never scale.
9. **Does difficulty repeat a fixed pattern?** **Yes.** Exact same `26/22/18/18/16%` mix from W5→∞ and exact same 15-wave boss cycle (`butcher → plague → juggernaut`).
10. **Why does it feel hard early then repetitive?** Front-loaded novelty (all 5 types + batch×2 + first boss by W5), flat threat plateau after W11–14, pure HP-sponge scaling, solo empty-arena boss fights, dead map-specific weights, and **2.5s of dead intermission air** (`intermissionSec` is never passed to `HUD.update()`!).
11. **Are the 3 bosses used effectively?** **No:**
    - `plague` is **missing its spore pool** (`config.js:285` comment promises it; `Boss.js:373–393` only fires an 8-orb ring).
    - Survival **ignores `mapDef.bossId`** (always opens with `butcher` even on Forest/Military).
    - No boss HP-threshold enrage/phase-2 behaviors.
    - Flat boss damage/speed/coin/score rewards forever.
    - `Boss._contactCooldown` is not reset on `spawn()`.
12. **Are all 5 zombie types used throughout?** In Survival W5+, yes (fixed weights). In Campaign, **M1/M2/M4 never spawn `elite` (0%)**, and M5's briefing promises *"elite hordes"* while only spawning 10% on W4. **Dead code:** `SpawnManager.pickZombieType(wave, mapId)` (`SpawnManager.js:142–177`) has biome-specific weights (extra `toxic` on Forest, earlier `tank`/`elite` on Military) but is **never called**.

---

## 5. Proposed Four-Character Ability System

**Strict Rule:** Abilities attach strictly to `equipped.characters` ID via a code-side `CHARACTER_ABILITIES` module (`src/systems/CharacterAbilities.js`). **`outfits`, `headgear`, and `accessories` remain 100% cosmetic-only with zero stats.**

### Starting Balance Proposal (Conservative & Tested Against L5 Weapons)

| Character (`id`) | Class Ability | Passive (Always Active) | Optional Active Ability *(Stage 2)* | Cooldown / Limit | Gameplay Impact | Visual Signifier (Legible at `0.50` Zoom) |
|---|---|---|---|---|---|---|
| **Field Survivor** (`default`) | **Scavenger** | **`+20%` coins earned** at kill/wave/pickup time; **`+15px` pickup magnet radius**; **`+15%` ammo granted** by ammo pickups (non-infinite weapons) | **Supply Flare** *(optional)*: spawns 1 guaranteed `ammo` or `health` pickup nearby (prefers missing HP < 60%) | `45s` CD (1 use/wave cap) | Smooth early-game economy & ammo sustain without inflating the 22-slot pickup pool or multiplying `2X DMG` buff drops | Subtle warm olive/gold pickup pulse ring + `+X` bonus coin pop (`COLORS.goldHex`) |
| **Tactical Soldier** (`soldier`) | **Combat Training** | **`-15%` reload time** (clamped `>= 250ms`); **`+8%` weapon damage** (`computeWeaponStats`, NOT stacked double with `2X DMG`); **`-12%` spread** | **Steady Stance** *(optional)*: `3.5s` window with **`-35%` spread & `+15%` fire rate** (respects `45ms` hard floor) while moving `-20%` slower | `22s` CD | Crisp gunfeel across all 5 weapons; avoids blowing past HMG `45ms` floor or causing sniper 1-shot boss spikes | Brief crisp steel-blue muzzle glint + subtle shoulder chevrons on active stance |
| **Desert Scout** (`scout`) | **Survival Instinct** | **`+8%` move speed** (additive to `moveSpeedBonus`, soft-capped with Haste); **`+25%` buff duration** on pickups (`2X DMG`/`HASTE`/`SHIELD`); **`+20%` heal amount** from medkits (`35 → 42 HP`) | **Adrenaline Surge** *(optional)*: cleanses slow / bursts **`+25%` speed** for `2.5s` when activated (or auto-triggers below `30%` HP) | `26s` CD (or once/wave if auto) | Excels at kiting, boss-telegraph dodging, and leveraging map pickups on high-zoom Forest/Military runs | Warm amber dust-streak dash motes + pulsing amber rim when low-HP instinct triggers |
| **Night Operative** (`operative`) | **Shadow Reflex** | **`+140ms` post-hit i-frames** (`280 → 420ms`); **`+10%` critical hit chance** (**`1.45×`** damage, applied *before* `2X DMG` cap so sniper can't 1-shot bosses); **`12%` dodge chance** on non-boss hits | **Phase Step** *(optional)*: short `120px` tactical dash along move vector with **`260ms` i-frames**, wall-safe via `resolveCircleObstacles` | `10s` CD | High-skill flanking & clutch escapes; rewards aggressive shotgun/rifle positioning without invalidating `SHIELD` | Crimson/slate afterimage silhouettes + crisp `DODGE` / `CRIT` floating text |

> **Recommended Rollout:** Ship **passives only first (Stage 1)** to validate balance cleanly with zero extra mobile button clutter (`MobileControlsConfig.js` stays at 6 controls!). Only add optional **active abilities (Stage 2)** after Stage 1 playtesting confirms demand and comfortable Android HUD space.

### Architecture Fit
- **Zero cosmetic save migration:** derive ability object from `cosmeticSaveManager.getEquippedAppearance().characters`.
- **Single stat pipeline:** add optional `characterMods` parameter to `WeaponSystem.init/refreshStats()` & `UpgradeSystem.computeWeaponStats()` (re-applying `45ms` fire-rate and `250ms` reload floors **after** class multipliers!).
- **All 4 damage sites fixed:** update boss melee (`GameScene.js:816`), boss shockwave (`line 827`), and enemy projectiles (`line 947`) to handle `res.blocked` / `res.dodged` consistently.
- **No mid-run stat exploits:** changing character during Pause updates visuals immediately; stat changes apply safely on next run start (or show `"CLASS CHANGES APPLY NEXT RUN"` toast).

---

## 6. Proposed 15-Wave Structured Progression Example

Uses **all 5 existing zombie types, 3 existing bosses, and 3 maps** (wiring `SpawnManager.pickZombieType(wave, mapId)` so Forest leans `toxic` and Military leans `tank`/`elite`!). Introduces **4 named difficulty tiers**, **reward/recovery waves**, **horde surge events**, **mini-bosses** (scaled existing elite/tank variants with crown/aura — zero new sprites required!), and **biome-first bosses** (`city → butcher`, `forest → plague`, `military → juggernaut` on W5!).

| Wave | Tier / Event Type | Theme & Composition | Est. Count (City) | Key Tactical Twist |
|---:|---|---|---:|---|
| 1 | **Tier I — Outbreak** (Intro) | `85% walker`, `15% runner` | 10 | Safe onboarding, slower `1100ms` trickle |
| 2 | **Tier I — Outbreak** | `60% walker`, `28% runner`, `12% toxic` | 14 | Introduces ranged `toxic` spitter (teaches cover/LOS) |
| 3 | **Tier I — Outbreak** | `48% walker`, `26% runner`, `14% toxic`, `12% tank` | 18 | Introduces armored `tank` (teaches kiting & ammo conservation) |
| 4 | **Tier I — Mini-Boss** | `40% walker`, `22% runner`, `16% toxic`, `16% tank`, `6% elite` + **1 Alpha Brute** (`tank` 2.0× HP, amber aura) | 20 + 1 | Introduces `elite` + first mid-tier threat test before boss |
| **5** | **Tier I Finale — Major Boss** | Escort trickle (`max 6`) + **Map Signature Boss** (`butcher` / `plague` / `juggernaut`) | 10 + **Boss** | Boss arrives with light escort after Wave 5 prelude + guaranteed drops |
| 6 | **Tier II — Escalation (Recovery)** | `50% walker`, `25% runner`, `15% toxic`, `10% tank` | 16 | **Supply Wave**: guaranteed `health` + `ammo` + `coin` drops mid-wave; `3.5s` HUD countdown |
| 7 | **Tier II — Runner Surge** *(Event)* | `25% walker`, **`55% runner`**, `10% toxic`, `10% elite` | 28 | Fast burst waves from alternating perimeter zones |
| 8 | **Tier II — Siege** | `24% walker`, `16% runner`, **`28% toxic`**, **`24% tank`**, `8% elite` | 26 | Ranged crossfire + heavy shields (rewards sniper pierce / shotgun) |
| 9 | **Tier II — Twin Mini-Boss** | Balanced mix + **2 Alpha Elites** (`elite` 1.8× HP) | 24 + 2 | Tests crowd-splitting + target prioritization |
| **10** | **Tier II Finale — Major Boss** | Light escort (`max 8`) + **2nd Rotation Boss** (with **Enrage Phase 2 at 50% HP**: `+15%` speed, shorter volley CD) | 14 + **Boss** | Escalated boss mechanics (add missing `plague` spore pool!) |
| 11 | **Tier III — Containment (Recovery)** | `40% walker`, `25% runner`, `20% toxic`, `15% elite` | 20 | Breather + high-value `coin` drops & buff crate |
| 12 | **Tier III — Toxic Tide** *(Event)* | `20% walker`, `20% runner`, **`42% toxic`**, `10% tank`, `8% elite` | 30 | Heavy zone denial; rewards `1x–3x` tactical camera zoom & cover |
| 13 | **Tier III — Armored Column** *(Event)* | `20% walker`, `15% runner`, `15% toxic`, **`35% tank`**, `15% elite` | 24 | High-EHP push; tests weapon upgrades & ammo pouch |
| 14 | **Tier III — Pre-Omega Storm** | High-tempo balanced (`20/24/20/18/18%`) + **2 Mini-Bosses** | 34 + 2 | Full 5-type stress test |
| **15** | **Tier III Finale — Major Boss** | Escort (`max 10`) + **3rd Rotation Boss (`juggernaut` / Omega)** (Enrage Phase 2 at 50% HP + summon pressure) | 18 + **Boss** | Full first-cycle climax; bonus milestone coin/score payout |

*(Campaign M1–M6 keeps explicit handcrafted 3–4 wave scripts, fixing M5 so it genuinely features `elite` enemies as promised in its briefing!)*

---

## 7. Long-Term Endless Progression (Wave 16+)

Beyond Wave 15, **do NOT** just keep multiplying HP linearly while freezing everything else. Enter **Tier IV — Endless Overrun**, structured in **5-wave adaptive cycles**:

- **Controlled Scaling Curves (no runaway bullet sponges):**
  - **Zombie HP:** Soft-logarithmic / piecewise scale (`+14%/w` W1–15, **`+9%/w` W16–30**, **`+6%/w` W31+**) so weapons stay crisp and kills remain satisfying.
  - **Zombie & Boss Damage:** Mild capped scaling (`+3%/wave` after W5, **capped at `1.85×`** by W33) so dodging stays meaningful without unfair 1-shots!
  - **Boss Speed:** Mild capped scaling (`+2%/boss cycle`, **capped at `1.22×`**).
  - **Reward Scaling:** Kill & boss coin rewards scale gently (`+4%/wave`, capped at `2.0×`) so long runs stay rewarding!
- **Rotating Wave Modifiers (non-HP variety!):** Every wave after W15 pulls 1 modifier (2 after W25, never repeating the same one back-to-back):
  - **Sprint Pack** (fast runner surge, tighter spacing)
  - **Acid Barrage** (extra `toxic` spitters, slightly faster orb speed)
  - **Iron Wall** (extra `tank`s + 1 mini-boss)
  - **Blood Moon** (`+20%` coins, dark crimson tint, aggressive spawn bursts)
  - **Supply Drop** (every 5-wave post-boss wave `W16/21/26/...` stays a guaranteed breather with ammo + health drops)
- **Endless Boss Escalation (W20, W25, W30...):**
  - **W20 / W25:** Enraged single boss with escort + **1 Mini-Boss**.
  - **W30+:** Cycle advances to **Apex** modifier (faster telegraph recovery, `plague` leaves lingering spore pool, `butcher` double-charge chain, `juggernaut` summons upgraded `runner`/`elite` instead of only `walker`).
  - Keep `maxConcurrent` strictly capped (`<= 34` regular + `<= 6` summons) so mid-range Android FPS never collapses!

---

## 8. Balance & Technical Risks

| Risk | Severity | Detail & Mitigation |
|---|---|---|
| **Combat Training × Sniper / HMG Caps** | High | L5 `sniper` (`261`, `pierce: 3`) × `2X DMG` (`522 × 3 = 1566`) can burst `butcher` (`1050`) quickly; L5 `hmg` (`61ms`) is only `16ms` above the `45ms` floor. **Mitigation:** Keep Soldier passive modest (`+8%` dmg, `-15%` reload, `-12%` spread), cap crit multiplier (`1.45×`), and re-apply `45ms`/`250ms` floors *after* class bonuses. |
| **Scavenger × Pickup Pool Saturation** | Medium | `pickups` pool is only `22` slots (`22s` life). Extra drops can silently starve health/ammo drops. **Mitigation:** Scavenger boosts **coin value + ammo-per-pickup + pickup radius** (NOT raw spawn spam!), and never force-spawns extra `2X DMG` buffs. |
| **Shadow Reflex × Speed Stacking** | Medium | L5 `BOOTS` (`350 px/s`) + `HASTE` (`483 px/s`) already outruns W14+ `runner` (`258 px/s`) and nears `butcher` charge (`520 px/s`). **Mitigation:** Cap Scout total passive+boots bonus smoothly so bosses retain pressure; keep Operative focused on **i-frames + dodge chance + dash CD** instead of raw passive run speed. |
| **Mobile Performance & `O(Z²)` AI** | Medium | `ZombieAISystem.js:39–52` runs `O(Z²)` separation (`~1,560` checks/frame at 40 active), plus `candidates = []` per bullet (`GameScene.js:862`) and unpooled `_floatingText`. **Mitigation:** Keep `maxConcurrent <= 34` + `MAX_ACTIVE_SUMMONS <= 6`; never raise total enemy cap on mobile to fake difficulty! |
| **Camera Zoom `0.50` Readability** | Medium | At `4x` zoom-out (`0.50`) on `844×390`, `runner` is `~8.5px` radius, `toxic` orb is `3.5px`, HP bar is `2.5px`, boss telegraph stroke is `1.5px`. **Mitigation:** High-contrast mini-boss aura rings (`3px+`), crisp colored event banners, and class ability cues drawn with clear halos. |
| **Desktop & Mobile Controls** | Low | Preserve `WASD`, mouse aim, `MANUAL` click/hold, cursor-targeted `AUTO` strict LOS, `1–5`/`Q`/`R`/`T`/`Esc`, and all 6 customizable mobile controls. Do not add a 7th mobile button in Stage 1 (passives only!). |
| **Save & Mode Independence** | Low | Keep `shadow_survival_save_v1`, `shadow_survival_cosmetics_v1`, and `shadow_survival_mobile_controls_v1` at `version: 1` (no destructive resets!). Keep `completedMissions` Campaign-exclusive; scale wave clear & kill rewards cleanly at earn time (never inside `recordRun()`). |
| **Achievement Power Creep** | Low | `AchievementManager` reads aggregate totals (`totalKills`, `bestWave`, `endurance_3m`, `coin_collector`). Keep class passives in the `8%–25%` band so achievements remain meaningful. |

---

## 9. Recommended Staged Implementation Plan

1. **Stage 1 — Core Bug Fixes & Quick Progression Wins (Low Risk)**
   - Wire `SpawnManager.pickZombieType(wave, mapId)` into `WaveManager` (enabling biome-specific mixes + fixing Campaign M5 `elite` hordes).
   - Start Survival boss rotation on `mapDef.bossId` (signature boss on W5!).
   - Surface `intermissionSec` countdown on `HUD.js` (kills the 2.5s dead air!).
   - Fix `Boss._contactCooldown` reset in `Boss.spawn()` and update all 4 damage sites in `GameScene.js` to handle `res.blocked`.
2. **Stage 2 — Four-Character Passive Abilities**
   - Add pure `src/systems/CharacterAbilities.js` (keyed by `'default' | 'soldier' | 'scout' | 'operative'`).
   - Add optional `characterMods` to `WeaponSystem` / `UpgradeSystem.computeWeaponStats()` (enforcing `45ms`/`250ms` floors).
   - Wire passive hooks into `Player.js` & `GameScene.js`; update `SurvivorCustomizationScene.js` copy conditionally (characters show ability badge/summary; outfits/headgear/accessories keep `'COSMETIC ONLY'`).
   - Keep `MobileControlsConfig.js` at 6 controls.
3. **Stage 3 — Structured 15-Wave Phases, Events & Boss Enrage**
   - Add wave event descriptors (`recovery`, `runner_surge`, `toxic_tide`, `armored_column`, `mini_boss`, `major_boss`) to `WaveManager.js` (or new pure `src/systems/WaveDirector.js`).
   - Add Boss **Phase 2 Enrage at 50% HP** + implement the missing **`plague` spore pool** hazard!
   - Add light escort spawning during boss waves + mild capped damage/reward scaling + post-W15 adaptive endless modifiers.
4. **Stage 4 (Optional) — Active Class Abilities**
   - Only after Stage 2/3 playtesting: add optional active ability button (`abilityBtn`) to `VirtualJoystick`, `MobileControlsConfig` (backwards-compatible v1 default!), `ControlCustomizerScene`, and desktop `Space`/`Shift` binding.

---

## 10. Required Automated Tests & Regression Checklist (For Implementation Phase)

- [ ] **Character abilities:** Every character ID resolves valid passive modifiers; `outfits`/`headgear`/`accessories` remain strictly cosmetic-only (zero stat keys).
- [ ] **Weapon floor enforcement:** Soldier + L5 `hmg` never drops below `45ms` fire rate; reload never drops below `250ms`; no double-applied damage multiplier.
- [ ] **Damage call sites:** All 4 damage sources (`zombie`, `boss` melee, `boss` shockwave, enemy projectile) respect `blocked`/`dodged` flags consistently.
- [ ] **Save compatibility:** `shadow_survival_save_v1`, `shadow_survival_cosmetics_v1`, and `shadow_survival_mobile_controls_v1` remain 100% intact with zero forced resets.
- [ ] **Wave & Biome Progression:** W1–W15 sequence spawns intended types, recovery waves, mini-bosses, signature W5 map boss, and Campaign M5 `elite` zombies; W16+ applies non-repeating modifiers within `maxConcurrent <= 34` + `summons <= 6` caps.
- [ ] **Boss Enrage & `plague` Spore Pool:** Triggers cleanly once at `<= 50% HP`; spore pools expire and clean up on wave clear / boss death / restart.
- [ ] **Regression:** Desktop `WASD` + `MANUAL`/`AUTO` cursor-targeted LOS shooting, 5 weapons, 3 maps, 3 bosses, mobile twin-stick + `scopeBtn` `1x–4x` zoom, Armory, Customization, PWA, and Campaign vs Survival reward separation all continue passing.

---

*Audit complete — read-only. Zero source files were modified, and no commits, pushes, or deployments were made.*
