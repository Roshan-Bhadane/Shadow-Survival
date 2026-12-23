// Loads, renders, and manages map geometry, obstacles, atmospheric lights, and spawn points.

import { WORLD } from '../config.js';
import { clamp, dist } from '../utils/math.js';
import { buildAbandonedCityMap } from './AbandonedCity.js';
import { buildDarkForestMap } from './DarkForest.js';
import { buildMilitaryOutpostMap } from './MilitaryOutpost.js';

const MAP_BUILDERS = {
  city: buildAbandonedCityMap,
  forest: buildDarkForestMap,
  military: buildMilitaryOutpostMap
};

const FALLBACK_COLORS = {
  ground_city: 0x22252b,
  ground_forest: 0x18231a,
  ground_military: 0x24282e,
  obs_car_red: 0x7c2c2c,
  obs_car_blue: 0x2c4866,
  obs_barrier: 0x6c727a,
  obs_crate: 0x6f5534,
  obs_tree: 0x234028,
  obs_rock: 0x555b57,
  obs_log: 0x4d3a28,
  obs_container_olive: 0x3f4e32,
  obs_container_gray: 0x4b5563,
  obs_sandbag: 0x8e7c5b,
  obs_bunker: 0x5b6169
};

const TEXTURE_ALIASES = {
  obs_car_red: { key: 'prop_car', tint: 0xffb3b3 },
  obs_car_blue: { key: 'prop_car', tint: 0x9ec5fe },
  obs_barrier: { key: 'prop_barricade', tint: 0xffffff },
  obs_crate: { key: 'prop_building', tint: 0xb09676 },
  obs_tree: { key: 'prop_tree', tint: 0xffffff },
  obs_rock: { key: 'prop_rock', tint: 0xffffff },
  obs_log: { key: 'prop_barricade', tint: 0x8d6e53 },
  obs_container_olive: { key: 'prop_container', tint: 0xb5c99a },
  obs_container_gray: { key: 'prop_container', tint: 0xc2c9d6 },
  obs_sandbag: { key: 'prop_sandbag', tint: 0xffffff },
  obs_bunker: { key: 'prop_bunker', tint: 0xffffff }
};

export function getMapDataById(mapId = 'city') {
  const builder = MAP_BUILDERS[mapId] || MAP_BUILDERS.city;
  return builder();
}

export class MapManager {
  constructor(scene) {
    this.scene = scene;
    this.mapData = null;
    this.obstacles = [];
    this.objects = [];
    this.lightSprites = [];
  }

  load(mapId = 'city') {
    this.clear();

    const data = getMapDataById(mapId);
    this.mapData = data;
    this.obstacles = data.obstacles.map((o) => ({ ...o }));

    if (!this.scene || !this.scene.add) {
      return data;
    }

    const { width, height } = data;

    // 1. Ground layer
    if (this.scene.textures?.exists(data.groundTexture)) {
      const ground = this.scene.add
        .tileSprite(width * 0.5, height * 0.5, width, height, data.groundTexture)
        .setDepth(-100);
      this.objects.push(ground);
    } else {
      const ground = this.scene.add
        .rectangle(
          width * 0.5,
          height * 0.5,
          width,
          height,
          FALLBACK_COLORS[data.groundTexture] || 0x1d2026
        )
        .setDepth(-100);
      this.objects.push(ground);
    }

    // 2. Subtle grime / scorch / moss / blood decals
    const decorGfx = this.scene.add.graphics().setDepth(-90);
    for (const d of data.decor) {
      decorGfx.fillStyle(d.color, d.alpha);
      decorGfx.fillCircle(d.x, d.y, d.r);
    }
    this.objects.push(decorGfx);

    // 3. World perimeter wall border
    const border = this.scene.add.graphics().setDepth(-45);
    const pad = WORLD.padding - 12;
    border.lineStyle(24, 0x0b0d11, 0.92);
    border.strokeRect(pad, pad, width - pad * 2, height - pad * 2);
    border.lineStyle(3, 0x5c626d, 0.55);
    border.strokeRect(WORLD.padding - 2, WORLD.padding - 2, width - (WORLD.padding - 2) * 2, height - (WORLD.padding - 2) * 2);
    this.objects.push(border);

    // 4. Obstacle contact shadows + obstacle sprites
    for (const obs of this.obstacles) {
      const shadow = this.scene.add
        .rectangle(obs.x + 8, obs.y + 10, obs.w + 8, obs.h + 8, 0x000000, 0.42)
        .setRotation(obs.angle || 0)
        .setDepth(-40);
      this.objects.push(shadow);

      const alias = TEXTURE_ALIASES[obs.texture];
      const texKey = this.scene.textures?.exists(obs.texture)
        ? obs.texture
        : alias && this.scene.textures?.exists(alias.key)
          ? alias.key
          : null;

      if (texKey) {
        const isRotatedSandbag = texKey === 'prop_sandbag' && obs.h > obs.w;
        const img = this.scene.add
          .image(obs.x, obs.y, texKey)
          .setDisplaySize(isRotatedSandbag ? obs.h : obs.w, isRotatedSandbag ? obs.w : obs.h)
          .setRotation(isRotatedSandbag ? (obs.angle || 0) + Math.PI / 2 : (obs.angle || 0))
          .setDepth(5);
        const appliedTint = obs.tint && obs.tint !== 0xffffff ? obs.tint : alias?.tint;
        if (appliedTint && appliedTint !== 0xffffff) {
          img.setTint(appliedTint);
        }
        this.objects.push(img);
      } else {
        const rect = this.scene.add
          .rectangle(obs.x, obs.y, obs.w, obs.h, FALLBACK_COLORS[obs.texture] || 0x4f5560)
          .setStrokeStyle(2, 0x16181d, 0.9)
          .setRotation(obs.angle || 0)
          .setDepth(5);
        this.objects.push(rect);
      }
    }

    // 5. Soft fog tint overlay
    const fog = this.scene.add
      .rectangle(width * 0.5, height * 0.5, width, height, data.fogColor, data.fogAlpha)
      .setDepth(110);
    this.objects.push(fog);

    // 6. Atmospheric flickering lamps / spore glow
    for (let i = 0; i < data.lights.length; i += 1) {
      const l = data.lights[i];
      const glow = this.scene.add
        .circle(l.x, l.y, l.r, l.color, l.alpha)
        .setDepth(115);
      if (typeof glow.setBlendMode === 'function') {
        glow.setBlendMode('ADD');
      }
      this.objects.push(glow);
      this.lightSprites.push({
        sprite: glow,
        baseAlpha: l.alpha,
        flicker: Boolean(l.flicker),
        phase: i * 1.9
      });
    }

    return data;
  }

  getMapData() {
    return this.mapData;
  }

  getObstacles() {
    return this.obstacles;
  }

  getPlayerSpawn() {
    return this.mapData?.playerSpawn
      ? { ...this.mapData.playerSpawn }
      : { x: WORLD.width * 0.5, y: WORLD.height * 0.5 };
  }

  getRandomSpawnPoint(playerPos = null, minDist = 340) {
    const zones = this.mapData?.spawnZones || [];
    if (zones.length === 0) {
      return { x: 160, y: 160 };
    }

    let candidates = zones;
    if (playerPos) {
      const farZones = zones.filter((z) => dist(z.x, z.y, playerPos.x, playerPos.y) >= minDist);
      if (farZones.length > 0) {
        candidates = farZones;
      }
    }

    const zone = candidates[Math.floor(Math.random() * candidates.length)];
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.random() * (zone.r || 60);

    const minX = WORLD.padding + 28;
    const maxX = WORLD.width - WORLD.padding - 28;
    const minY = WORLD.padding + 28;
    const maxY = WORLD.height - WORLD.padding - 28;

    return {
      x: clamp(zone.x + Math.cos(angle) * radius, minX, maxX),
      y: clamp(zone.y + Math.sin(angle) * radius, minY, maxY)
    };
  }

  update(timeMs = 0) {
    for (const entry of this.lightSprites) {
      if (!entry.flicker) continue;
      const wave =
        Math.sin(timeMs * 0.0045 + entry.phase) * 0.25 +
        Math.sin(timeMs * 0.017 + entry.phase * 2.1) * 0.14;
      entry.sprite.setAlpha(clamp(entry.baseAlpha * (1 + wave), 0.02, 0.32));
    }
  }

  clear() {
    for (const obj of this.objects) {
      if (obj && typeof obj.destroy === 'function') {
        obj.destroy();
      }
    }
    this.objects = [];
    this.lightSprites = [];
    this.obstacles = [];
  }

  destroy() {
    this.clear();
    this.mapData = null;
  }
}

export default MapManager;
