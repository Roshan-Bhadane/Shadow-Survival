// Evaluates and tracks all 11 player achievements against SaveManager data.

import { ACHIEVEMENTS } from '../config.js';
import { clamp } from '../utils/math.js';

export class AchievementManager {
  constructor(saveManager) {
    this.saveManager = saveManager;
  }

  getStatValue(statKey) {
    const data = this.saveManager?.getData?.();
    if (!data) return 0;

    switch (statKey) {
      case 'totalKills':
        return data.totalKills || 0;
      case 'bestWave':
        return data.bestWave || 0;
      case 'totalBossesKilled':
        return data.totalBossesKilled || 0;
      case 'unlockedWeaponsCount':
        return Array.isArray(data.unlockedWeapons) ? data.unlockedWeapons.length : 0;
      case 'totalCoinsEarned':
        return data.totalCoinsEarned || 0;
      case 'completedMissionsCount':
        return Array.isArray(data.completedMissions) ? data.completedMissions.length : 0;
      case 'bestSurvivalSec':
        return data.bestSurvivalSec || 0;
      default:
        return 0;
    }
  }

  evaluate() {
    if (!this.saveManager) return [];
    const unlockedSet = new Set(this.saveManager.getData()?.achievements || []);
    const newlyUnlocked = [];

    for (const ach of ACHIEVEMENTS) {
      if (unlockedSet.has(ach.id)) continue;
      const current = this.getStatValue(ach.stat);
      if (current >= ach.target) {
        if (this.saveManager.unlockAchievement(ach.id)) {
          unlockedSet.add(ach.id);
          newlyUnlocked.push(ach);
        }
      }
    }

    return newlyUnlocked;
  }

  getAllWithStatus() {
    const unlockedSet = new Set(this.saveManager?.getData?.()?.achievements || []);
    return ACHIEVEMENTS.map((ach) => {
      const current = this.getStatValue(ach.stat);
      const unlocked = unlockedSet.has(ach.id);
      const progress = unlocked ? 1 : clamp(current / Math.max(1, ach.target), 0, 1);
      return {
        ...ach,
        unlocked,
        current: Math.min(current, ach.target),
        rawCurrent: current,
        progress
      };
    });
  }

  getUnlockedCount() {
    const unlockedSet = new Set(this.saveManager?.getData?.()?.achievements || []);
    let count = 0;
    for (const ach of ACHIEVEMENTS) {
      if (unlockedSet.has(ach.id)) count += 1;
    }
    return count;
  }

  getTotalCount() {
    return ACHIEVEMENTS.length;
  }
}

export default AchievementManager;
