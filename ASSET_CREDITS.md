# SHADOW SURVIVAL — ASSET CREDITS & LICENSES

All visual and audio assets bundled in **SHADOW SURVIVAL** are **100% original, locally generated, royalty-free assets** produced specifically for this project. No copyrighted third-party images, audio tracks, or external runtime URLs are used.

**License for original generated assets:** MIT / CC0-compatible for educational demonstration (STARKS Tech Club Showcase).

---

## Visual Assets (SVG Vector Art)

Generated deterministically by [`scripts/generate-assets.mjs`](scripts/generate-assets.mjs).

| Category | Directory / Files | Description |
|---|---|---|
| Player | `public/assets/player/player_sheet.svg` | 8-frame top-down tactical survivor (`idle`, `walk`, `shoot`, `reload`, `hurt`, `death`) |
| Zombies (5 types) | `public/assets/zombies/zombie_{walker,runner,tank,toxic,elite}_sheet.svg` | 6-frame top-down sheets for each zombie archetype |
| Bosses (3 types) | `public/assets/bosses/boss_{butcher,plague,juggernaut}_sheet.svg` | 6-frame top-down boss sprite sheets (144×144 per frame) |
| Weapons (5) | `public/assets/weapons/weapon_{pistol,shotgun,rifle,sniper,hmg}.svg` | Side-view tactical weapon silhouettes |
| Projectiles & FX | `public/assets/projectiles/*.svg`, `public/assets/effects/*.svg` | Bullets, toxic spit, muzzle flash, blood splatter |
| Ground Tiles | `public/assets/maps/ground_{city,forest,military}.svg` | Seamless 256×256 top-down surfaces |
| Map Props | `public/assets/environments/prop_*.svg` | Wrecked cars, barricades, ruined walls, pine trees, boulders, containers, sandbags, bunkers |
| Pickups (6) | `public/assets/pickups/pickup_{health,ammo,damage,speed,shield,coin}.svg` | Glowing dark-contrast collectible badges |
| UI Icons | `public/assets/ui/*.svg` | HUD/menu icons and favicon |

---

## Audio Assets (WAV SFX + Web Audio Music)

Sound effects generated mathematically by [`scripts/generate-audio.mjs`](scripts/generate-audio.mjs) into `public/assets/audio/`:
`pistol.wav`, `shotgun.wav`, `rifle.wav`, `sniper.wav`, `hmg.wav`, `reload.wav`, `empty.wav`, `zombie_growl.wav`, `zombie_hit.wav`, `zombie_die.wav`, `player_hurt.wav`, `pickup_health.wav`, `pickup_ammo.wav`, `pickup_generic.wav`, `boss_roar.wav`, `boss_die.wav`, `wave_clear.wav`, `gameover.wav`, `click.wav`, `buy.wav`.

Dual-mode dark-horror music (`menu` ambient tension + `game` industrial pulse) synthesized live via the **Web Audio API** in [`src/systems/AudioManager.js`](src/systems/AudioManager.js).

---

## Open-Source Packages

| Library | Version | License | Role |
|---|---|---|---|
| [Phaser 3](https://phaser.io/) | `^3.87.0` | MIT | 2D HTML5 game engine |
| [Vite](https://vitejs.dev/) | `^6.1.0` | MIT | Dev server and production bundler |

---

## Generation Note

Because the AI image-generation endpoint returned `HTTP 503 UNAVAILABLE` during this session, all visual assets were engineered procedurally as sharp, transparent, multi-frame SVGs guaranteeing uniform alignment, instant offline loading, and zero external dependencies.
