// Dedicated cosmetic persistence manager.
// Stores ONLY cosmetic ownership & equipped IDs under a separate storage key
// and delegates ALL coin reads/spends to the existing SaveManager.

import {
  COSMETIC_CATEGORIES,
  getCategoryItems,
  getCosmeticItem,
  getDefaultEquipped,
  getDefaultOwned,
  isAchievementUnlockMet
} from './CosmeticCatalog.js';

export const COSMETIC_STORAGE_KEY = 'shadow_survival_cosmetics_v1';
export const COSMETIC_SAVE_VERSION = 1;

export function getDefaultCosmeticSave() {
  return {
    version: COSMETIC_SAVE_VERSION,
    owned: getDefaultOwned(),
    equipped: getDefaultEquipped()
  };
}

function safeCost(item) {
  if (!item || typeof item.cost !== 'number' || !Number.isFinite(item.cost)) return 0;
  return Math.max(0, Math.floor(item.cost));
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

export function sanitizeCosmeticSave(raw) {
  const defaults = getDefaultCosmeticSave();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaults;
  }

  if (raw.version !== undefined && raw.version !== COSMETIC_SAVE_VERSION) {
    return defaults;
  }

  const rawOwned =
    raw.owned && typeof raw.owned === 'object' && !Array.isArray(raw.owned) ? raw.owned : {};
  const rawEquipped =
    raw.equipped && typeof raw.equipped === 'object' && !Array.isArray(raw.equipped)
      ? raw.equipped
      : {};

  const owned = {};
  const equipped = {};

  for (const category of COSMETIC_CATEGORIES) {
    const validIds = new Set(getCategoryItems(category).map((item) => item.id));
    const defaultId = defaults.equipped[category];

    const list = Array.isArray(rawOwned[category]) ? rawOwned[category] : [];
    const seen = new Set();
    const cleaned = [];
    for (const id of list) {
      if (typeof id === 'string' && validIds.has(id) && !seen.has(id)) {
        seen.add(id);
        cleaned.push(id);
      }
    }

    // Ensure default item is always owned.
    if (!seen.has(defaultId)) {
      cleaned.unshift(defaultId);
      seen.add(defaultId);
    }

    owned[category] = cleaned;

    const eq = rawEquipped[category];
    equipped[category] =
      typeof eq === 'string' && validIds.has(eq) && seen.has(eq) ? eq : defaultId;
  }

  return {
    version: COSMETIC_SAVE_VERSION,
    owned,
    equipped
  };
}

export class CosmeticSaveManager {
  constructor(storageKey = COSMETIC_STORAGE_KEY, storageProvider = undefined) {
    this.storageKey = storageKey || COSMETIC_STORAGE_KEY;
    this.storage = storageProvider === undefined ? resolveDefaultStorage() : storageProvider;
    this.data = getDefaultCosmeticSave();
    this.load();
  }

  load() {
    if (!this.storage || typeof this.storage.getItem !== 'function') {
      this.data = sanitizeCosmeticSave(this.data);
      return this.getState();
    }
    try {
      const rawText = this.storage.getItem(this.storageKey);
      if (!rawText) {
        this.data = getDefaultCosmeticSave();
        return this.getState();
      }
      const parsed = JSON.parse(rawText);
      this.data = sanitizeCosmeticSave(parsed);
    } catch {
      this.data = getDefaultCosmeticSave();
    }
    return this.getState();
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

  getState() {
    const owned = {};
    for (const category of COSMETIC_CATEGORIES) {
      owned[category] = [...(this.data.owned[category] || [])];
    }
    return {
      version: this.data.version,
      owned,
      equipped: { ...this.data.equipped }
    };
  }

  getEquippedAppearance() {
    return { ...this.data.equipped };
  }

  isOwned(category, id, achievements = []) {
    const item = getCosmeticItem(category, id);
    if (!item) return false;
    if (item.unlock?.type === 'default') return true;
    if (this.data.owned[category]?.includes(id)) return true;
    if (isAchievementUnlockMet(item, achievements)) return true;
    return false;
  }

  getItemState(category, id, { coins = 0, achievements = [] } = {}) {
    const item = getCosmeticItem(category, id);
    if (!item) return 'locked';

    const owned = this.isOwned(category, id, achievements);
    if (owned && this.data.equipped[category] === id) {
      return 'equipped';
    }
    if (owned) {
      return 'owned';
    }

    const unlockType = item.unlock?.type;
    if (unlockType === 'coins' || unlockType === 'achievement_or_coins') {
      const cost = safeCost(item);
      if (typeof coins === 'number' && Number.isFinite(coins) && coins >= cost) {
        return 'available';
      }
    }

    return 'locked';
  }

  canPurchase(category, id, { coins = 0, achievements = [] } = {}) {
    const item = getCosmeticItem(category, id);
    if (!item) {
      return { ok: false, reason: 'invalid_item', cost: 0 };
    }
    if (this.isOwned(category, id, achievements)) {
      return { ok: false, reason: 'already_owned', cost: 0 };
    }

    const unlockType = item.unlock?.type;
    if (unlockType !== 'coins' && unlockType !== 'achievement_or_coins') {
      return { ok: false, reason: 'not_purchasable', cost: 0 };
    }

    const cost = safeCost(item);
    if (typeof coins !== 'number' || !Number.isFinite(coins) || coins < cost) {
      return { ok: false, reason: 'insufficient_coins', cost };
    }

    return { ok: true, reason: 'ok', cost };
  }

  purchaseItem(category, id, saveManager) {
    const item = getCosmeticItem(category, id);
    if (!saveManager || typeof saveManager.spendCoins !== 'function') {
      return { ok: false, reason: 'missing_save_manager', cost: 0, item };
    }

    const saveData = typeof saveManager.getData === 'function' ? saveManager.getData() : null;
    const coins = typeof saveData?.coins === 'number' ? saveData.coins : 0;
    const achievements = Array.isArray(saveData?.achievements) ? saveData.achievements : [];

    const check = this.canPurchase(category, id, { coins, achievements });
    if (!check.ok) {
      return { ok: false, reason: check.reason, cost: check.cost, item };
    }

    const spent = saveManager.spendCoins(check.cost);
    if (!spent) {
      return { ok: false, reason: 'insufficient_coins', cost: check.cost, item };
    }

    if (!Array.isArray(this.data.owned[category])) {
      this.data.owned[category] = [];
    }
    if (!this.data.owned[category].includes(id)) {
      this.data.owned[category].push(id);
    }

    this.save();
    return { ok: true, reason: 'purchased', cost: check.cost, item };
  }

  equipItem(category, id, saveManager = null) {
    const item = getCosmeticItem(category, id);
    if (!item) {
      return { ok: false, reason: 'invalid_item' };
    }

    const achievements = Array.isArray(saveManager?.getData?.()?.achievements)
      ? saveManager.getData().achievements
      : [];

    if (!this.isOwned(category, id, achievements)) {
      return { ok: false, reason: 'locked' };
    }

    if (!Array.isArray(this.data.owned[category])) {
      this.data.owned[category] = [];
    }
    if (!this.data.owned[category].includes(id)) {
      this.data.owned[category].push(id);
    }

    this.data.equipped[category] = id;
    this.save();
    return { ok: true, reason: 'equipped' };
  }

  resetCosmetics() {
    this.data = getDefaultCosmeticSave();
    this.save();
    return this.getState();
  }
}

export default CosmeticSaveManager;
