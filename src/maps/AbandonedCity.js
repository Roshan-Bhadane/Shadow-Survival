// Abandoned City — wide ruined intersection with wrecked vehicles, roadblocks, and streetlamps.

import { WORLD } from '../config.js';

export function buildAbandonedCityMap() {
  return {
    id: 'city',
    name: 'ABANDONED CITY',
    groundTexture: 'ground_city',
    fogColor: 0x0b0e14,
    fogAlpha: 0.22,
    width: WORLD.width,
    height: WORLD.height,
    playerSpawn: { x: 960, y: 640 },
    spawnZones: [
      { x: 160, y: 160, r: 90 },
      { x: 960, y: 130, r: 100 },
      { x: 1760, y: 160, r: 90 },
      { x: 140, y: 640, r: 100 },
      { x: 1780, y: 640, r: 100 },
      { x: 160, y: 1120, r: 90 },
      { x: 960, y: 1150, r: 100 },
      { x: 1760, y: 1120, r: 90 }
    ],
    // Generous >= 140px corridors between all obstacles and around center spawn (960, 640).
    obstacles: [
      // Wrecked cars flanking the main crossroads
      { x: 430, y: 340, w: 126, h: 62, texture: 'obs_car_red', angle: 0.08, tint: 0xffffff, blocksBullets: true },
      { x: 1490, y: 340, w: 126, h: 62, texture: 'obs_car_blue', angle: -0.06, tint: 0xffffff, blocksBullets: true },
      { x: 450, y: 940, w: 126, h: 62, texture: 'obs_car_blue', angle: -0.1, tint: 0xffffff, blocksBullets: true },
      { x: 1480, y: 940, w: 126, h: 62, texture: 'obs_car_red', angle: 0.07, tint: 0xffffff, blocksBullets: true },

      // Concrete roadblocks guarding inner intersection quadrants
      { x: 740, y: 410, w: 108, h: 36, texture: 'obs_barrier', angle: 0, tint: 0xffffff, blocksBullets: true },
      { x: 1180, y: 410, w: 108, h: 36, texture: 'obs_barrier', angle: 0, tint: 0xffffff, blocksBullets: true },
      { x: 740, y: 870, w: 108, h: 36, texture: 'obs_barrier', angle: 0, tint: 0xffffff, blocksBullets: true },
      { x: 1180, y: 870, w: 108, h: 36, texture: 'obs_barrier', angle: 0, tint: 0xffffff, blocksBullets: true },

      // Side-street supply crates & barriers
      { x: 380, y: 640, w: 68, h: 68, texture: 'obs_crate', angle: 0.12, tint: 0xffffff, blocksBullets: true },
      { x: 1540, y: 640, w: 68, h: 68, texture: 'obs_crate', angle: -0.1, tint: 0xffffff, blocksBullets: true },
      { x: 960, y: 270, w: 108, h: 36, texture: 'obs_barrier', angle: 0, tint: 0xd0d4da, blocksBullets: true },
      { x: 960, y: 1010, w: 108, h: 36, texture: 'obs_barrier', angle: 0, tint: 0xd0d4da, blocksBullets: true }
    ],
    decor: [
      // Oil slicks, scorch marks, and outbreak grime decals
      { x: 960, y: 640, r: 95, color: 0x1e2128, alpha: 0.36 },
      { x: 430, y: 360, r: 62, color: 0x120c0c, alpha: 0.38 },
      { x: 1490, y: 350, r: 58, color: 0x111317, alpha: 0.35 },
      { x: 760, y: 500, r: 34, color: 0x4d1010, alpha: 0.28 },
      { x: 1160, y: 780, r: 42, color: 0x4d1010, alpha: 0.26 },
      { x: 480, y: 920, r: 54, color: 0x181512, alpha: 0.36 },
      { x: 1440, y: 930, r: 52, color: 0x3b0f0f, alpha: 0.25 },
      { x: 260, y: 520, r: 40, color: 0x17191f, alpha: 0.3 },
      { x: 1650, y: 750, r: 44, color: 0x17191f, alpha: 0.3 }
    ],
    lights: [
      { x: 640, y: 360, r: 210, color: 0xffb347, alpha: 0.14, flicker: true },
      { x: 1280, y: 360, r: 200, color: 0xffa94d, alpha: 0.12, flicker: false },
      { x: 640, y: 920, r: 210, color: 0xffb347, alpha: 0.13, flicker: false },
      { x: 1280, y: 920, r: 210, color: 0xffa94d, alpha: 0.14, flicker: true },
      { x: 960, y: 640, r: 260, color: 0xffe0b2, alpha: 0.1, flicker: false }
    ]
  };
}

export default buildAbandonedCityMap;
