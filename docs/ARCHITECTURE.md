# SHADOW SURVIVAL — Architecture Guide (For Students)

A concise walkthrough of how **SHADOW SURVIVAL** is built for **STARKS Tech Club** demonstrations.

---

## 1. Scene Flow (10 Phaser Scenes)

```text
BootScene -> PreloadScene -> MainMenuScene
                               ├─▶ CampaignScene ──┐
                               ├─▶ ShopScene       │
                               ├─▶ AchievementsScene
                               ├─▶ SettingsScene   │
                               └─▶ GameScene ◀─────┘
                                     ├─▶ PauseScene
                                     └─▶ GameOverScene (Defeat / Mission Victory)
```

## 2. Core Technical Highlights

- **Dual Shooting Mode (Manual + Auto-Aim):** `GameScene` switches seamlessly between mouse-aimed manual shooting (default) and smart threat-prioritizing auto-shooting (`findAutoAimTarget` checks distance + obstacle line-of-sight via `lineIntersectsRect`).
- **5 Distinct Weapons + Upgrade Scaling:** Pistol, Shotgun (6-pellet spread), Assault Rifle (full-auto), Sniper Rifle (3-target piercing), and Heavy Machine Gun (75-round belt), each with 5 upgradeable stats (`damage`, `fireRate`, `magazine`, `reload`, `accuracy`).
- **Object-Pooled Entities:** Zombies, bullets, toxic projectiles, and pickups are pre-allocated and recycled to sustain smooth 60 FPS even during intense late waves.
- **Smart Steering AI:** Zombies combine direct pursuit, soft zombie-to-zombie separation (so hordes flank organically), and tangential obstacle wall-sliding using `circleRectResolve` so they never stack into a single sprite or walk through solid cars/trees/bunkers.
- **3 Unique Boss Patterns:** Iron Butcher (telegraphed charge), Plague Lord (radial toxic volley ring), and Omega Subject-09 (hybrid burst + charge + zombie summon).
- **3 Distinct Top-Down Maps:** Abandoned City, Dark Forest, and Military Outpost with unique ground tiles, physical cover obstacles, lighting, and atmosphere.
- **Zero-Backend Persistence:** All progression, weapons, upgrades, campaign clears, achievements, and settings validate cleanly in `localStorage` with graceful fallback if unavailable.
