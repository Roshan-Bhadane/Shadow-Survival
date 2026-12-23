// Dark Forest — foggy pine clearing with moss boulders, fallen timber, and eerie lantern glow.

import { WORLD } from '../config.js';

export function buildDarkForestMap() {
  return {
    id: 'forest',
    name: 'DARK FOREST',
    groundTexture: 'ground_forest',
    fogColor: 0x09120c,
    fogAlpha: 0.36,
    width: WORLD.width,
    height: WORLD.height,
    playerSpawn: { x: 960, y: 640 },
    spawnZones: [
      { x: 150, y: 150, r: 90 },
      { x: 960, y: 125, r: 110 },
      { x: 1770, y: 150, r: 90 },
      { x: 135, y: 640, r: 100 },
      { x: 1785, y: 640, r: 100 },
      { x: 150, y: 1130, r: 90 },
      { x: 960, y: 1155, r: 110 },
      { x: 1770, y: 1130, r: 90 }
    ],
    // Organic clusters with >= 145px clearance so hordes weave cleanly without getting stuck.
    obstacles: [
      // Outer pine clusters
      { x: 360, y: 310, w: 86, h: 86, texture: 'obs_tree', angle: 0, tint: 0xffffff, blocksBullets: true },
      { x: 1560, y: 300, w: 86, h: 86, texture: 'obs_tree', angle: 0, tint: 0xffffff, blocksBullets: true },
      { x: 340, y: 960, w: 86, h: 86, texture: 'obs_tree', angle: 0, tint: 0xffffff, blocksBullets: true },
      { x: 1580, y: 960, w: 86, h: 86, texture: 'obs_tree', angle: 0, tint: 0xffffff, blocksBullets: true },

      // Mid-ring boulders & trees
      { x: 640, y: 360, w: 82, h: 68, texture: 'obs_rock', angle: 0.2, tint: 0xffffff, blocksBullets: true },
      { x: 1290, y: 370, w: 84, h: 70, texture: 'obs_rock', angle: -0.15, tint: 0xffffff, blocksBullets: true },
      { x: 630, y: 920, w: 84, h: 70, texture: 'obs_rock', angle: -0.18, tint: 0xffffff, blocksBullets: true },
      { x: 1290, y: 910, w: 82, h: 68, texture: 'obs_rock', angle: 0.22, tint: 0xffffff, blocksBullets: true },

      // Fallen logs / camp cover flanking the clearing
      { x: 420, y: 640, w: 122, h: 42, texture: 'obs_log', angle: 1.48, tint: 0xffffff, blocksBullets: true },
      { x: 1500, y: 640, w: 122, h: 42, texture: 'obs_log', angle: -1.45, tint: 0xffffff, blocksBullets: true },
      { x: 960, y: 290, w: 118, h: 42, texture: 'obs_log', angle: 0.05, tint: 0xffffff, blocksBullets: true },
      { x: 960, y: 990, w: 118, h: 42, texture: 'obs_log', angle: -0.04, tint: 0xffffff, blocksBullets: true },

      // Abandoned ranger crates near edge trails
      { x: 740, y: 640, w: 58, h: 58, texture: 'obs_crate', angle: 0.18, tint: 0x9ab091, blocksBullets: true },
      { x: 1180, y: 640, w: 58, h: 58, texture: 'obs_crate', angle: -0.14, tint: 0x9ab091, blocksBullets: true }
    ],
    decor: [
      { x: 960, y: 640, r: 120, color: 0x1e2c1b, alpha: 0.3 },
      { x: 650, y: 400, r: 70, color: 0x20351a, alpha: 0.26 },
      { x: 1290, y: 880, r: 72, color: 0x2c3e18, alpha: 0.25 },
      { x: 370, y: 340, r: 85, color: 0x0d180e, alpha: 0.34 },
      { x: 1560, y: 320, r: 82, color: 0x0d180e, alpha: 0.34 },
      { x: 820, y: 520, r: 36, color: 0x456b1b, alpha: 0.2 },
      { x: 1110, y: 760, r: 40, color: 0x456b1b, alpha: 0.2 },
      { x: 360, y: 940, r: 78, color: 0x0d180e, alpha: 0.32 }
    ],
    lights: [
      { x: 960, y: 640, r: 290, color: 0x94d82d, alpha: 0.08, flicker: true },
      { x: 740, y: 640, r: 180, color: 0xffc078, alpha: 0.11, flicker: true },
      { x: 1180, y: 640, r: 180, color: 0xffc078, alpha: 0.11, flicker: true },
      { x: 640, y: 360, r: 190, color: 0x74b816, alpha: 0.09, flicker: false },
      { x: 1290, y: 910, r: 190, color: 0x74b816, alpha: 0.09, flicker: false }
    ]
  };
}

export default buildDarkForestMap;
