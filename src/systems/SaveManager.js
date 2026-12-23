// Persistent save manager with defensive sanitization and safe storage fallback.

import {
  ACHIEVEMENTS,
  CAMPAIGN_MISSIONS,
  DEFAULT_SAVE,
  GAME_INFO,
  MAPS,
  PLAYER_UPGRADES,
  WEAPON_UPGRADE_STATS,
  WEAPONS
} from '../config.js';
import { clamp } from '../utils/math.js';
import { getPlayerUpgradeCost, getWeaponUpgradeCost } from './UpgradeSystem.js';

const WEAPON_IDS = new Set(WEAPONS.map((w) => w.id));
const WEAPON_MAP = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));
const WEAPON_STAT_LIMITS = Object.fromEntries(WEAPON_UPGRADE_STATS.map((s) => [s.id, s.maxLevel]));
const PLAYER_STAT_LIMITS = Object.fromEntries(PLAYER_UPGRADES.map((s) => [s.id, s.maxLevel]));
const MAP_IDS = new Set(MAPS.map((m) => m.id));
const MISSION_IDS = new Set(CAMPAIGN_MISSIONS.map((m) => m.id));
const MISSION_MAP = Object.fromEntries(CAMPAIGN_MISSIONS.map((m) => [m.id, m]));
const ACHIEVEMENT_IDS = new Set(ACHIEVEMENTS.map((a) => a.id));

function cloneDefault() {
  return JSON.parse(JSON.stringify(DEFAULT_SAVE));
}

function safeNonNegInt(val, fallback = 0) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, Math.floor(val));
}

function safeNonNegFloat(val, fallback = 0) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, val);
}

function sanitizeSettings(rawSettings, fallback = DEFAULT_SAVE.settings) {
  const src = rawSettings && typeof rawSettings === 'object' ? rawSettings : {};
  const base = fallback && typeof fallback === 'object' ? fallback : DEFAULT_SAVE.settings;

  const musicVol =
    typeof src.musicVolume === 'number' && Number.isFinite(src.musicVolume)
      ? src.musicVolume
      : base.musicVolume;
  const sfxVol =
    typeof src.sfxVolume === 'number' && Number.isFinite(src.sfxVolume)
      ? src.sfxVolume
      : base.sfxVolume;
  const aimSens =
    typeof src.aimSensitivity === 'number' && Number.isFinite(src.aimSensitivity)
      ? src.aimSensitivity
      : base.aimSensitivity;

  return {
    musicEnabled:
      typeof src.musicEnabled === 'boolean' ? src.musicEnabled : Boolean(base.musicEnabled),
    sfxEnabled: typeof src.sfxEnabled === 'boolean' ? src.sfxEnabled : Boolean(base.sfxEnabled),
    musicVolume: Number(clamp(musicVol, 0, 1).toFixed(3)),
    sfxVolume: Number(clamp(sfxVol, 0, 1).toFixed(3)),
    shootingMode:
      src.shootingMode === 'auto' || src.shootingMode === 'manual'
        ? src.shootingMode
        : base.shootingMode === 'auto'
          ? 'auto'
          : 'manual',
    aimSensitivity: Number(clamp(aimSens, 0.4, 2.0).toFixed(3)),
    reducedEffects:
      typeof src.reducedEffects === 'boolean'
        ? src.reducedEffects
        : Boolean(base.reducedEffects)
  };
}

function uniqueValidIds(arr, validSet) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    if (typeof item === 'string' && validSet.has(item) && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

export function sanitizeSaveData(raw) {
  const base = cloneDefault();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return base;
  }

  const coins = safeNonNegInt(raw.coins, base.coins);
  const totalCoinsEarned = Math.max(coins, safeNonNegInt(raw.totalCoinsEarned, base.totalCoinsEarned));

  const unlockedWeapons = uniqueValidIds(raw.unlockedWeapons, WEAPON_IDS);
  if (!unlockedWeapons.includes('pistol')) {
    unlockedWeapons.unshift('pistol');
  }

  const selectedWeapon =
    typeof raw.selectedWeapon === 'string' &&
    WEAPON_IDS.has(raw.selectedWeapon) &&
    unlockedWeapons.includes(raw.selectedWeapon)
      ? raw.selectedWeapon
      : 'pistol';

  const weaponUpgrades = {};
  const rawWUp =
    raw.weaponUpgrades && typeof raw.weaponUpgrades === 'object' ? raw.weaponUpgrades : {};
  for (const weaponId of WEAPON_IDS) {
    const srcW = rawWUp[weaponId] && typeof rawWUp[weaponId] === 'object' ? rawWUp[weaponId] : {};
    weaponUpgrades[weaponId] = {};
    for (const [statId, maxLvl] of Object.entries(WEAPON_STAT_LIMITS)) {
      const lvl = safeNonNegInt(srcW[statId], 0);
      weaponUpgrades[weaponId][statId] = Math.min(maxLvl, lvl);
    }
  }

  const playerUpgrades = {};
  const rawPUp =
    raw.playerUpgrades && typeof raw.playerUpgrades === 'object' ? raw.playerUpgrades : {};
  for (const [statId, maxLvl] of Object.entries(PLAYER_STAT_LIMITS)) {
    const lvl = safeNonNegInt(rawPUp[statId], 0);
    playerUpgrades[statId] = Math.min(maxLvl, lvl);
  }

  const selectedMap =
    typeof raw.selectedMap === 'string' && MAP_IDS.has(raw.selectedMap)
      ? raw.selectedMap
      : base.selectedMap;

  const completedMissions = uniqueValidIds(raw.completedMissions, MISSION_IDS);
  const achievements = uniqueValidIds(raw.achievements, ACHIEVEMENT_IDS);

  return {
    version: DEFAULT_SAVE.version,
    coins,
    totalCoinsEarned,
    totalKills: safeNonNegInt(raw.totalKills, 0),
    totalWavesSurvived: safeNonNegInt(raw.totalWavesSurvived, 0),
    totalBossesKilled: safeNonNegInt(raw.totalBossesKilled, 0),
    totalRuns: safeNonNegInt(raw.totalRuns, 0),
    bestWave: safeNonNegInt(raw.bestWave, 0),
    bestSurvivalSec: Number(safeNonNegFloat(raw.bestSurvivalSec, 0).toFixed(1)),
    bestScore: safeNonNegInt(raw.bestScore, 0),
    selectedWeapon,
    unlockedWeapons,
    weaponUpgrades,
    playerUpgrades,
    selectedMap,
    completedMissions,
    achievements,
    settings: sanitizeSettings(raw.settings, base.settings)
  };
}

function resolveDefaultStorage() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export class SaveManager {
  constructor(storageKey = GAME_INFO.storageKey, storageProvider = undefined) {
    this.storageKey = storageKey || GAME_INFO.storageKey;
    this.storage = storageProvider === undefined ? resolveDefaultStorage() : storageProvider;
    this.data = cloneDefault();
    this.load();
  }

  load() {
    if (!this.storage || typeof this.storage.getItem !== 'function') {
      this.data = sanitizeSaveData(this.data);
      return this.data;
    }
    try {
      const rawText = this.storage.getItem(this.storageKey);
      if (!rawText) {
        this.data = cloneDefault();
        return this.data;
      }
      const parsed = JSON.parse(rawText);
      this.data = sanitizeSaveData(parsed);
    } catch {
      this.data = cloneDefault();
    }
    return this.data;
  }

  save() {
    if (!this.storage || typeof this.storage.setItem !== 'function') {
      return false;
    }
    try {
      this.storage.setItem(this.storageKey, JSON.stringify(this.data));
      return true;
    } catch {
      return false;
    }
  }

  getData() {
    return this.data;
  }

  getSettings() {
    return this.data.settings;
  }

  updateSettings(partial = {}) {
    if (!partial || typeof partial !== 'object') return this.data.settings;
    this.data.settings = sanitizeSettings(
      { ...this.data.settings, ...partial },
      this.data.settings
    );
    this.save();
    return this.data.settings;
  }

  addCoins(amount) {
    const safe = safeNonNegInt(amount, 0);
    if (safe <= 0) return this.data.coins;
    this.data.coins += safe;
    this.data.totalCoinsEarned += safe;
    this.save();
    return this.data.coins;
  }

  spendCoins(amount) {
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) return false;
    const cost = Math.floor(amount);
    if (this.data.coins < cost) return false;
    this.data.coins -= cost;
    this.save();
    return true;
  }

  selectWeapon(weaponId) {
    if (!WEAPON_IDS.has(weaponId)) return false;
    if (!this.isWeaponUnlocked(weaponId)) return false;
    this.data.selectedWeapon = weaponId;
    this.save();
    return true;
  }

  isWeaponUnlocked(weaponId) {
    return this.data.unlockedWeapons.includes(weaponId);
  }

  unlockWeapon(weaponId) {
    const def = WEAPON_MAP[weaponId];
    if (!def) return false;
    if (this.isWeaponUnlocked(weaponId)) return false;
    if (this.data.coins < def.unlockCost) return false;
    this.data.coins -= def.unlockCost;
    this.data.unlockedWeapons.push(weaponId);
    this.save();
    return true;
  }

  getWeaponUpgradeLevel(weaponId, statId) {
    if (!WEAPON_IDS.has(weaponId) || !(statId in WEAPON_STAT_LIMITS)) return 0;
    return this.data.weaponUpgrades[weaponId]?.[statId] ?? 0;
  }

  upgradeWeapon(weaponId, statId) {
    if (!WEAPON_IDS.has(weaponId) || !(statId in WEAPON_STAT_LIMITS)) return false;
    if (!this.isWeaponUnlocked(weaponId)) return false;
    const current = this.getWeaponUpgradeLevel(weaponId, statId);
    const cost = getWeaponUpgradeCost(statId, current);
    if (cost === null || this.data.coins < cost) return false;
    this.data.coins -= cost;
    if (!this.data.weaponUpgrades[weaponId]) {
      this.data.weaponUpgrades[weaponId] = {
        damage: 0,
        fireRate: 0,
        magazine: 0,
        reload: 0,
        accuracy: 0
      };
    }
    this.data.weaponUpgrades[weaponId][statId] = current + 1;
    this.save();
    return true;
  }

  getPlayerUpgradeLevel(statId) {
    if (!(statId in PLAYER_STAT_LIMITS)) return 0;
    return this.data.playerUpgrades?.[statId] ?? 0;
  }

  upgradePlayer(statId) {
    if (!(statId in PLAYER_STAT_LIMITS)) return false;
    const current = this.getPlayerUpgradeLevel(statId);
    const cost = getPlayerUpgradeCost(statId, current);
    if (cost === null || this.data.coins < cost) return false;
    this.data.coins -= cost;
    this.data.playerUpgrades[statId] = current + 1;
    this.save();
    return true;
  }

  selectMap(mapId) {
    if (!MAP_IDS.has(mapId)) return false;
    this.data.selectedMap = mapId;
    this.save();
    return true;
  }

  completeMission(missionId, rewardCoins) {
    const mission = MISSION_MAP[missionId];
    if (!mission) {
      return { completed: false, firstClear: false, reward: 0 };
    }

    const rawCompleted = this.data.completedMissions;
    const hadInvalid = !Array.isArray(rawCompleted);
    const sanitizedCompleted = uniqueValidIds(rawCompleted, MISSION_IDS);
    const hadDuplicatesOrJunk = !hadInvalid && sanitizedCompleted.length !== rawCompleted.length;
    this.data.completedMissions = sanitizedCompleted;

    const alreadyCompleted = this.data.completedMissions.includes(missionId);
    const firstClear = !alreadyCompleted;
    let reward = 0;

    if (firstClear) {
      this.data.completedMissions.push(missionId);
      const payout =
        rewardCoins === undefined
          ? safeNonNegInt(mission.rewardCoins, 0)
          : safeNonNegInt(rewardCoins, 0);
      reward = payout;
      if (reward > 0) {
        this.data.coins += reward;
        this.data.totalCoinsEarned += reward;
      }
    }

    if (firstClear || hadInvalid || hadDuplicatesOrJunk) {
      this.save();
    }

    return { completed: true, firstClear, reward };
  }

  recordRun({
    score = 0,
    kills = 0,
    wavesSurvived = 0,
    bossesKilled = 0,
    survivalSec = 0,
    coinsEarned = 0
  } = {}) {
    const safeScore = safeNonNegInt(score, 0);
    const safeKills = safeNonNegInt(kills, 0);
    const safeWaves = safeNonNegInt(wavesSurvived, 0);
    const safeBosses = safeNonNegInt(bossesKilled, 0);
    const safeSurvival = Number(safeNonNegFloat(survivalSec, 0).toFixed(1));
    const safeCoins = safeNonNegInt(coinsEarned, 0);

    this.data.totalRuns += 1;
    this.data.totalKills += safeKills;
    this.data.totalWavesSurvived += safeWaves;
    this.data.totalBossesKilled += safeBosses;

    if (safeCoins > 0) {
      this.data.coins += safeCoins;
      this.data.totalCoinsEarned += safeCoins;
    }

    this.data.bestScore = Math.max(this.data.bestScore, safeScore);
    this.data.bestWave = Math.max(this.data.bestWave, safeWaves);
    this.data.bestSurvivalSec = Math.max(this.data.bestSurvivalSec, safeSurvival);

    this.save();
    return this.data;
  }

  unlockAchievement(id) {
    if (!ACHIEVEMENT_IDS.has(id)) return false;
    if (this.data.achievements.includes(id)) return false;
    this.data.achievements.push(id);
    this.save();
    return true;
  }

  resetProgress() {
    const preservedSettings = sanitizeSettings(this.data.settings, DEFAULT_SAVE.settings);
    this.data = cloneDefault();
    this.data.settings = preservedSettings;
    this.save();
    return this.data;
  }
}

export default SaveManager;
