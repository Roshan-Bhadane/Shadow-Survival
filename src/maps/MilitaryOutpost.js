// Military Outpost — Sector 09 reinforced yard with steel containers, bunkers, and sandbags.

import { WORLD } from '../config.js';

export function buildMilitaryOutpostMap() {
  return {
    id: 'military',
    name: 'MILITARY OUTPOST',
    groundTexture: 'ground_military',
    fogColor: 0x101318,
    fogAlpha: 0.26,
    width: WORLD.width,
    height: WORLD.height,
    playerSpawn: { x: 960, y: 640 },
    spawnZones: [
      { x: 155, y: 155, r: 95 },
      { x: 960, y: 125, r: 110 },
      { x: 1765, y: 155, r: 95 },
      { x: 135, y: 640, r: 100 },
      { x: 1785, y: 640, r: 100 },
      { x: 155, y: 1125, r: 95 },
      { x: 960, y: 1155, r: 110 },
      { x: 1765, y: 1125, r: 95 }
    ],
    // Tactical lanes with wide >= 145px firing corridors around central helipad (960, 640).
    obstacles: [
      // Heavy shipping containers forming corner choke lanes
      { x: 420, y: 310, w: 156, h: 68, texture: 'obs_container_olive', angle: 0, tint: 0xffffff, blocksBullets: true },
      { x: 1500, y: 310, w: 156, h: 68, texture: 'obs_container_gray', angle: 0, tint: 0xffffff, blocksBullets: true },
      { x: 420, y: 970, w: 156, h: 68, texture: 'obs_container_gray', angle: 0, tint: 0xffffff, blocksBullets: true },
      { x: 1500, y: 970, w: 156, h: 68, texture: 'obs_container_olive', angle: 0, tint: 0xffffff, blocksBullets: true },

      // Reinforced perimeter sandbag lines
      { x: 960, y: 310, w: 132, h: 38, texture: 'obs_sandbag', angle: 0, tint: 0xffffff, blocksBullets: true },
      { x: 960, y: 970, w: 132, h: 38, texture: 'obs_sandbag', angle: 0, tint: 0xffffff, blocksBullets: true },
      { x: 380, y: 640, w: 38, h: 124, texture: 'obs_sandbag', angle: 0, tint: 0xffffff, blocksBullets: true },
      { x: 1540, y: 640, w: 38, h: 124, texture: 'obs_sandbag', angle: 0, tint: 0xffffff, blocksBullets: true },

      // Inner bunker blocks / ammo crates around helipad
      { x: 690, y: 450, w: 72, h: 72, texture: 'obs_bunker', angle: 0, tint: 0xffffff, blocksBullets: true },
      { x: 1230, y: 450, w: 72, h: 72, texture: 'obs_bunker', angle: 0, tint: 0xffffff, blocksBullets: true },
      { x: 690, y: 830, w: 72, h: 72, texture: 'obs_bunker', angle: 0, tint: 0xffffff, blocksBullets: true },
      { x: 1230, y: 830, w: 72, h: 72, texture: 'obs_bunker', angle: 0, tint: 0xffffff, blocksBullets: true }
    ],
    decor: [
      // Helipad tarmac circle & blast marks
      { x: 960, y: 640, r: 135, color: 0x222831, alpha: 0.42 },
      { x: 960, y: 640, r: 112, color: 0x3b424c, alpha: 0.2 },
      { x: 420, y: 345, r: 62, color: 0x101418, alpha: 0.34 },
      { x: 1500, y: 945, r: 64, color: 0x101418, alpha: 0.34 },
      { x: 700, y: 520, r: 36, color: 0x451212, alpha: 0.26 },
      { x: 1220, y: 760, r: 38, color: 0x451212, alpha: 0.26 },
      { x: 960, y: 340, r: 44, color: 0x1a1c20, alpha: 0.32 }
    ],
    lights: [
      { x: 960, y: 640, r: 300, color: 0x74c0fc, alpha: 0.11, flicker: false },
      { x: 690, y: 450, r: 190, color: 0xffd43b, alpha: 0.1, flicker: true },
      { x: 1230, y: 450, r: 190, color: 0xffd43b, alpha: 0.1, flicker: false },
      { x: 690, y: 830, r: 190, color: 0x4dabf7, alpha: 0.11, flicker: false },
      { x: 1230, y: 830, r: 190, color: 0x4dabf7, alpha: 0.11, flicker: true }
    ]
  };
}

export default buildMilitaryOutpostMap;
