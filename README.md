# SHADOW SURVIVAL

> **THE DEAD ARE COMING. HOW LONG WILL YOU SURVIVE?**

A dark, atmospheric **2D Top-Down Zombie Survival Shooter** built with **Phaser 3**, **Vite**, **HTML5/CSS3**, **JavaScript ES Modules**, **LocalStorage**, and the **Web Audio API**.

Built for **STARKS Tech Club** showcase demonstrations and AI-assisted multi-agent game development learning.

---

## Features

- **Dual Shooting Modes:** Switch anytime between **Manual Shooting** (default mouse aim + left-click) and **Auto-Shooting** (smart closest line-of-sight target acquisition).
- **5 Distinct Weapons:** `M9 PISTOL`, `M870 SHOTGUN` (6-pellet spread), `AK-47 RIFLE` (full-auto), `M24 SNIPER` (3-target piercing), and `M249 HMG` (75-round sustained fire).
- **Working Armory & Upgrades:** Unlock weapons with earned coins and upgrade **Damage**, **Fire Rate**, **Magazine**, **Reload**, and **Accuracy**, plus survivor upgrades (**Armor**, **Boots**, **Ammo Pouch**).
- **5 Zombie Types:** `Walker`, `Runner`, `Tank`, `Toxic Spitter` (ranged acid projectiles), and `Elite Stalker`, driven by obstacle-avoiding steering AI with horde separation.
- **3 Unique Bosses:** `Iron Butcher` (telegraphed charge), `Plague Lord` (radial toxic volley ring), and `Omega Subject-09` (hybrid burst, charge & walker summon).
- **3 Playable Maps:** **Abandoned City**, **Dark Forest**, and **Military Outpost** with solid cover obstacles, flickering lights, fog/vignette, and decals.
- **2 Game Modes:** Endless **Survival Mode** (selectable map) and **6-Mission Campaign Mode** culminating in Omega Subject-09.
- **6 Pickups & Buffs:** Health pack, Ammo crate, 2× Damage boost, Haste speed boost, Energy Shield, and Bonus Coins.
- **11 Persistent Achievements**, full **LocalStorage** save validation, dark horror **Web Audio API** synthwave/industrial soundtrack + 20 generated WAV SFX, and **desktop + mobile touch controls** (virtual joystick + fire/reload/switch buttons).

---

## Controls

| Action | Desktop | Mobile / Touch |
|---|---|---|
| Move | `W` `A` `S` `D` or Arrow keys | Left virtual joystick |
| Aim | Mouse cursor | Auto-aim / touch drag |
| Shoot | Left Mouse Button (or Auto-Shoot mode) | `FIRE` button (or Auto-Shoot) |
| Reload | `R` | `RELOAD` button |
| Switch Weapon | `1`–`5` or Mouse Wheel | Weapon cycle button |
| Pause | `ESC` or `P` | Pause button |

---

## Getting Started

```bash
cd "SHADOW SURVIVAL"
npm install
npm run dev
```

### Run Core Tests
```bash
npm run test:core
```

### Regenerate Local Assets
```bash
node scripts/generate-assets.mjs
node scripts/generate-audio.mjs
```

### Build & Preview Production Bundle
```bash
npm run build
npm run preview
```

---

## Free Static Deployment

`vite.config.js` uses `base: './'`, so `dist/` deploys cleanly to any free static host:

- **GitHub Pages:** Build `./dist` in GitHub Actions and publish with `actions/deploy-pages@v4`.
- **Firebase Hosting (Free Spark Plan):** `firebase init hosting` (`dist` as public dir, SPA enabled) → `npm run build && firebase deploy --only hosting`.
- **Netlify Drop / Cloudflare Pages:** Drag `dist/` into Netlify Drop or connect repo with build command `npm run build` and output dir `dist`.

No backend, database, login, or billing is required.
