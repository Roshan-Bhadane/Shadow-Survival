# SHADOW SURVIVAL

> **THE DEAD ARE COMING. HOW LONG WILL YOU SURVIVE?**

A dark, atmospheric **2D Top-Down Zombie Survival Shooter** built with **Phaser 3.90.0**, **Vite 6.4.6**, **HTML5/CSS3**, **JavaScript ES Modules**, **LocalStorage**, and the **Web Audio API** — designed for both **Desktop** and **Android Landscape Mobile (PWA)**.

**Live Game:** https://roshan-bhadane.github.io/Shadow-Survival/

**Repository:** https://github.com/Roshan-Bhadane/Shadow-Survival

---

## Features

- **Two Game Modes:** Endless **Survival Mode** (3 selectable maps with biome enemy weighting and map signature bosses) and **6-Mission Campaign Mode** culminating in `OMEGA SUBJECT-09` (with elite hordes in Mission 5).
- **Cursor-Targeted Shooting (Desktop) & Twin-Stick Touch (Mobile):**
  - Desktop supports **Manual Mode** (mouse aim + Left Mouse Button hold) and **Cursor-Targeted Auto Mode** (fires automatically *only* while hovering a valid enemy with unobstructed line of sight — never proximity auto-aim).
  - Mobile uses dual multi-touch virtual joysticks: Left stick moves; Right stick supports **Mobile AUTO** (aim at a visible enemy to auto-fire from any zone, emerald/cyan indicator) and **Mobile MANUAL** (inner zone aims only, outer crimson ring fires continuously in the stick's direction).
- **5 Distinct Weapons:** `M9 PISTOL`, `M870 SHOTGUN` (6-pellet spread), `AK-47 RIFLE` (full-auto), `M24 SNIPER` (3-target piercing), and `M249 HMG` (75-round sustained fire).
- **4 Playable Survivor Classes (Passive + Active Abilities):** Distinct top-down silhouettes paired with gameplay-defining abilities — while outfits, headgear, and accessories remain **100% cosmetic-only**.
- **5 Zombie Types & Mini-Bosses:** `Walker`, `Runner`, `Tank`, `Toxic Spitter` (ranged acid projectiles), and `Elite Stalker`, plus escalated **`alpha_brute`** and **`alpha_elite`** mini-boss encounters.
- **3 Evolving Bosses:** `Iron Butcher` (charge / enraged double-charge), `Plague Lord` (radial toxic volley + **toxic spore pools**), and `Juggernaut` / `Omega Subject-09` (burst fire, shockwaves & enraged summons) — all entering **Phase 2 Enrage at ≤50% HP**.
- **4-Tier Wave Director & Endless W16+:** Curated Wave 1–15 pacing across 4 tiers (`OUTBREAK`, `ESCALATION`, `CONTAINMENT`, `ENDLESS OVERRUN`), recovery supply drops, clear intermission countdown (`NEXT WAVE IN 3... 2... 1...`), non-repeating W16+ modifiers, and bounded late-game scaling (`6.0×` base HP cap, `1.85×` damage cap, `1.22×` boss speed cap, `2.0×` reward cap).
- **Tactical Camera Zoom (`1×`–`4×`):** Smooth pinch-free zoom levels (`1×` default tactical view up to `4×` zoomed view) with a dedicated screen-pinned `uiCamera` so HUD and joysticks never scale or drift.
- **3 Playable Maps:** **Abandoned City** (balanced, Butcher), **Dark Forest** (toxic-heavy, Plague), and **Military Outpost** (tanks/elites early, Juggernaut).
- **Armory, Upgrades & Separate Survivor Customization:**
  - Responsive 2-column mobile-landscape **Armory** for weapon unlocks, weapon upgrades (**Damage**, **Fire Rate**, **Magazine**, **Reload**, **Accuracy**), and combat upgrades (**Armor**, **Boots**, **Ammo Pouch**).
  - Separate **Survivor Customization** screen with live top-down previews for playable characters and cosmetic-only outfits, headgear, and accessories.
- **Customizable Mobile Controls:** `SETTINGS → CUSTOMIZE LAYOUT` lets players drag, resize, adjust opacity, tune sensitivity/dead-zone/fire threshold, snap, and reset all **7 mobile controls** (`moveStick`, `aimStick`, `fireIndicator`, `reloadBtn`, `swapBtn`, `scopeBtn`, `abilityBtn`).
- **Immersive Landscape PWA:** Portrait orientation guard on touch phones, Fullscreen + orientation lock support (when supported by the browser), web app manifest, local PNG icons, capped `2×` high-DPI rendering (`displayDpi.js`), and offline-capable Service Worker (`shadow-survival-v18-2`).
- **11 Persistent Achievements**, full **LocalStorage** persistence (`shadow_survival_save_v1`, `shadow_survival_cosmetics_v1`, `shadow_survival_mobile_controls_v1`), dark horror **Web Audio API** music + local WAV SFX, and zero backend/paid dependencies.

---

## Playable Survivor Classes

| Character | Class | Passive | Active (`SPACE` / `E` / Mobile Btn) | Cooldown / Limit |
|---|---|---|---|---|
| **Field Survivor** | `SCAVENGER` | `+20%` coins, `+15%` ammo pickups, `+15px` pickup magnet | **SUPPLY FLARE** — spawns health (`<60%` HP) or ammo pickup | `45s` CD · `1/wave` |
| **Tactical Soldier** | `VANGUARD` | `+8%` dmg, `-15%` reload, `-12%` spread | **STEADY STANCE** — `+15%` fire rate, `-35%` spread, `-20%` speed (`3.5s`) | `22s` CD |
| **Desert Scout** | `PATHFINDER` | `+8%` move speed, `+25%` buff duration, `+20%` heal | **ADRENALINE SURGE** — `+25%` speed & clears slows (`2.5s`) | `26s` CD |
| **Night Operative** | `INFILTRATOR` | `420ms` i-frames, `10%` crit (`1.45×`), `12%` dodge vs zombies | **PHASE STEP** — `120px` wall-safe dash with `260ms` i-frames | `10s` CD |

> Hard weapon balance floors (`fireRateMs >= 45ms`, `reloadMs >= 250ms`, `spreadDeg >= 0.15°`) and a `1.85×` total speed cap are always enforced. **Outfits, headgear, and accessories are purely cosmetic.**

---

## Controls

| Action | Desktop | Mobile / Touch (Landscape) |
|---|---|---|
| Move | `W` `A` `S` `D` or Arrow keys | Left virtual joystick |
| Aim | Mouse cursor | Right joystick (**AUTO**: aim direction auto-fires on aligned target; **MANUAL**: inner ring aims only) |
| Shoot | Left Mouse Button (**Manual**) or hover enemy (**Cursor-Targeted Auto**) | Right joystick (**AUTO**: aligned visible enemy, no outer ring needed; **MANUAL**: outer crimson ring) |
| Active Ability | `SPACE` or `E` (or click ability badge) | Customizable `ABILITY` button |
| Reload | `R` | `RLD` button |
| Switch Weapon | `1`–`5`, `Q`, or Mouse Wheel | `SWAP` button |
| Camera Zoom | `HUD` / supported zoom control | `SCOPE` button (`1×`–`4×`) |
| Toggle Auto/Manual | `T` or HUD mode badge | HUD mode badge (desktop shooting mode) |
| Pause | `ESC` or `P` | Pause button |

---

## Installing as an Android App (PWA)

1. Open `https://roshan-bhadane.github.io/Shadow-Survival/` in **Chrome on Android**.
2. Open the Chrome menu and tap **Install app** or **Add to Home screen**.
3. Launch **SHADOW SURVIVAL** from your home screen icon.
4. Rotate your phone to **landscape** (tap **ENTER FULLSCREEN** on the menu if supported by your browser).

*(Exact menu wording and fullscreen/orientation-lock support vary by Android device and browser.)*

---

## Local Development, Tests & Build

```bash
cd "SHADOW SURVIVAL"
npm install
npm run dev
```

### Run Automated Core & Regression Tests
```bash
npm run test:core
```

### Production Build & Preview
```bash
npm run build
npm run preview
```

### Regenerate Local Assets (optional)
```bash
node scripts/generate-assets.mjs
node scripts/generate-audio.mjs
```

---

## Deployment

`vite.config.js` uses `base: './'`, and `.github/workflows/` builds and publishes `dist/` automatically to **GitHub Pages** on pushes to `main`. The app also deploys cleanly to any free static host (Netlify Drop, Cloudflare Pages, Firebase Hosting Spark plan) with zero backend, database, login, or billing required.

---

## Project Phase Status

- [x] **Phases 0–12:** Full core game build (10 Phaser scenes, 74+ local SVG/WAV assets, 3 maps, 5 weapons, 5 zombies, 3 bosses, Campaign & Survival, Shop, Achievements, Save system)
- [x] **Phase 13:** P0/P1 stabilization & cursor-targeted shooting (`5a06cb1`)
- [x] **Phase 14 & 14.1:** Mobile twin-stick controls & responsive layout hardening (`dbd1340`, `b8c3909`)
- [x] **Phase 15:** Immersive landscape mode, PWA installation & customizable mobile controls (`e1b5d77`)
- [x] **Phase 16:** Android UI fixes (Main Menu / Game Over), Pause naming consistency & Tactical Camera Zoom (`1×`–`4×`) (`68d86e2`)
- [x] **Phase 17:** 2-column mobile-landscape Armory redesign & separate Survivor Customization (`68d86e2`)
- [x] **Phase 18:** Survivor classes + passive/active abilities, 4-tier Wave Director, Boss Enrage, Plague spore pools, endless `6.0×` base HP cap, final release audit fixes & SW `v18-1` (pending live browser & physical Android verification)
- [ ] **Manual QA:** Real-device Android playtesting & live browser visual pass across all 4 classes, Waves 1–16+, Boss Enrage, and `abilityBtn` placement

See [PROJECT_STATUS.md](PROJECT_STATUS.md) and [PHASE_18_IMPLEMENTATION_REPORT.md](PHASE_18_IMPLEMENTATION_REPORT.md) for detailed implementation, audit, and verification records.
