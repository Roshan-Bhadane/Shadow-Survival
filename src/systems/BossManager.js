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
   * waveScale multiplies base boss HP (default 1).
   */
  spawnBoss(bossId, map, playerPos, waveScale = 1, obstacles = []) {
    if (!this.boss) {
      this.boss = new Boss(this.scene);
    } else if (this.boss.active) {
      this.boss.deactivate();
    }

    const listObstacles = obstacles.length > 0 ? obstacles : (map?.obstacles || []);
    const pt = this.spawnManager.getBossSpawnPoint(map, playerPos, listObstacles);
    this.boss.spawn(bossId, pt.x, pt.y, waveScale);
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
