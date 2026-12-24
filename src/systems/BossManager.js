import { Boss } from '../entities/Boss.js';
import { SpawnManager } from './SpawnManager.js';

export class BossManager {
  constructor(scene, spawnManager = null) {
    this.scene = scene;
    this.spawnManager = spawnManager || new SpawnManager();
    this.boss = null;
  }

  /**
   * Spawns a boss cleanly away from the player.
   * scaleOrOpts can be a numeric HP multiplier (backwards-compatible) or
   * { hpMult, damageMult, speedMult, rewardMult, enrageEnabled }.
   */
  spawnBoss(bossId, map, playerPos, scaleOrOpts = 1, obstacles = []) {
    if (!this.boss) {
      this.boss = new Boss(this.scene);
    } else if (this.boss.active) {
      this.boss.deactivate();
    }

    const listObstacles = obstacles.length > 0 ? obstacles : (map?.obstacles || []);
    const pt = this.spawnManager.getBossSpawnPoint(map, playerPos, listObstacles);
    this.boss.spawn(bossId, pt.x, pt.y, scaleOrOpts);
    return this.boss;
  }

  update(dtSec, playerPos, obstacles = [], callbacks = {}) {
    if (this.boss && this.boss.active) {
      this.boss.update(dtSec, playerPos, obstacles, callbacks);
    }
  }

  getActiveBoss() {
    return this.boss && this.boss.active ? this.boss : null;
  }

  clear() {
    if (this.boss) {
      this.boss.deactivate();
    }
  }

  destroy() {
    if (this.boss) {
      this.boss.destroy();
      this.boss = null;
    }
  }
}
