import { WORLD } from '../config.js';
import { clamp, dist, circleRectResolve } from '../utils/math.js';

export class SpawnManager {
  constructor(worldBounds = WORLD) {
    this.bounds = worldBounds;
  }

  _sampleZone(zone) {
    if (!zone) return null;
    const w = zone.w ?? zone.width;
    const h = zone.h ?? zone.height;
    if (typeof w === 'number' && typeof h === 'number') {
      // Support both center-anchored (matching math.js rects) and top-left zones
      const fitsCenter =
        zone.x - w * 0.5 >= -2 &&
        zone.y - h * 0.5 >= -2 &&
        zone.x + w * 0.5 <= this.bounds.width + 2 &&
        zone.y + h * 0.5 <= this.bounds.height + 2;
      const overflowsTopLeft =
        zone.x + w > this.bounds.width + 2 ||
        zone.y + h > this.bounds.height + 2;
      const useCenter = zone.anchor === 'center' || (fitsCenter && overflowsTopLeft);

      if (useCenter) {
        return {
          x: zone.x + (Math.random() - 0.5) * w,
          y: zone.y + (Math.random() - 0.5) * h
        };
      }
      return {
        x: zone.x + Math.random() * w,
        y: zone.y + Math.random() * h
      };
    }
    const radius = typeof zone.r === 'number' ? zone.r : (typeof zone.radius === 'number' ? zone.radius : null);
    if (radius !== null) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * radius;
      return {
        x: zone.x + Math.cos(a) * r,
        y: zone.y + Math.sin(a) * r
      };
    }
    if (typeof zone.x === 'number' && typeof zone.y === 'number') {
      return { x: zone.x, y: zone.y };
    }
    return null;
  }

  _samplePerimeter() {
    const pad = this.bounds.padding + 24;
    const minX = pad;
    const minY = pad;
    const maxX = this.bounds.width - pad;
    const maxY = this.bounds.height - pad;
    const side = Math.floor(Math.random() * 4);
    if (side === 0) return { x: minX + Math.random() * (maxX - minX), y: minY };
    if (side === 1) return { x: maxX, y: minY + Math.random() * (maxY - minY) };
    if (side === 2) return { x: minX + Math.random() * (maxX - minX), y: maxY };
    return { x: minX, y: minY + Math.random() * (maxY - minY) };
  }

  _isClearOfObstacles(x, y, clearance, obstacles) {
    if (!obstacles || obstacles.length === 0) return true;
    const probe = { x, y, r: clearance };
    for (let i = 0; i < obstacles.length; i++) {
      const r = obstacles[i];
      if (!r || r.solid === false) continue;
      const rect = typeof r.w === 'number' && typeof r.h === 'number'
        ? r
        : { x: r.x, y: r.y, w: r.width ?? 0, h: r.height ?? 0, angle: r.angle || 0 };
      if (circleRectResolve(probe, rect).hit) {
        return false;
      }
    }
    return true;
  }

  /**
   * Returns a safe spawn point from map.spawnZones (or perimeter fallback)
   * guaranteed to be at least minDist px away from playerPos whenever possible.
   */
  getSpawnPoint(map, playerPos, minDist = 320, obstacles = [], clearance = 26) {
    const zones = map?.spawnZones;
    const useZones = Array.isArray(zones) && zones.length > 0;
    const pad = this.bounds.padding + clearance;
    const listObstacles = obstacles.length > 0 ? obstacles : (map?.obstacles || []);

    let bestPoint = null;
    let bestDist = -1;

    for (let attempt = 0; attempt < 28; attempt++) {
      let pt = null;
      if (useZones && attempt < 20) {
        const zone = zones[Math.floor(Math.random() * zones.length)];
        pt = this._sampleZone(zone);
      } else {
        pt = this._samplePerimeter();
      }
      if (!pt) continue;

      const x = clamp(pt.x, pad, this.bounds.width - pad);
      const y = clamp(pt.y, pad, this.bounds.height - pad);
      const d = playerPos ? dist(x, y, playerPos.x, playerPos.y) : minDist + 1;

      const clear = this._isClearOfObstacles(x, y, clearance, listObstacles);
      if (clear && d >= minDist) {
        return { x, y };
      }

      if (clear && d > bestDist) {
        bestDist = d;
        bestPoint = { x, y };
      } else if (!bestPoint && d > bestDist) {
        bestDist = d;
        bestPoint = { x, y };
      }
    }

    if (bestPoint) return bestPoint;

    // Last-resort opposite-corner fallback
    const px = playerPos?.x ?? this.bounds.width / 2;
    const py = playerPos?.y ?? this.bounds.height / 2;
    return {
      x: px < this.bounds.width / 2 ? this.bounds.width - pad - 40 : pad + 40,
      y: py < this.bounds.height / 2 ? this.bounds.height - pad - 40 : pad + 40
    };
  }

  /**
   * Safe spawn point farther from the player for boss entrances.
   */
  getBossSpawnPoint(map, playerPos, obstacles = []) {
    return this.getSpawnPoint(map, playerPos, 480, obstacles, 52);
  }

  /**
   * Balanced wave/map enemy archetype selector.
   */
  pickZombieType(wave = 1, mapId = 'city') {
    const r = Math.random();
    const isForest = mapId === 'forest';
    const isMilitary = mapId === 'military';

    if (wave <= 1) {
      if (isMilitary && r < 0.25) return 'runner';
      if (r < 0.14) return 'runner';
      return 'walker';
    }
    if (wave === 2) {
      if (isMilitary && r < 0.15) return 'toxic';
      if (r < 0.30) return 'runner';
      return 'walker';
    }
    if (wave === 3) {
      if (r < 0.16) return 'toxic';
      if (r < (isForest ? 0.26 : 0.24)) return 'runner';
      if (isMilitary && r < 0.36) return 'tank';
      return 'walker';
    }
    if (wave === 4) {
      if (r < 0.14) return 'tank';
      if (r < 0.32) return 'toxic';
      if (r < 0.56) return 'runner';
      if (isMilitary && r < 0.66) return 'elite';
      return 'walker';
    }

    // Wave 5+ full undead roster
    if (r < (isMilitary ? 0.18 : 0.12)) return 'elite';
    if (r < (isMilitary ? 0.33 : 0.26)) return 'tank';
    if (r < (isForest ? 0.54 : 0.44)) return 'toxic';
    if (r < 0.70) return 'runner';
    return 'walker';
  }
}
