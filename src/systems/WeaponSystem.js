// Runtime weapon inventory, ammo management, reload timing, and firing cadence.

import { WEAPONS } from '../config.js';
import { computeWeaponStats } from './UpgradeSystem.js';

const WEAPON_MAP = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

export class WeaponSystem {
  constructor(saveManager = null) {
    this.saveManager = null;
    this.characterMods = null;
    this.activeWeaponId = 'pistol';
    this.runtime = {};
    this.statsCache = {};
    this.reloading = false;
    this.reloadTimerMs = 0;
    this.reloadDurationMs = 1000;
    this.fireCooldownMs = 0;

    if (saveManager) {
      this.init(saveManager);
    }
  }

  init(saveManager, characterMods = null) {
    this.saveManager = saveManager;
    this.characterMods =
      characterMods && typeof characterMods === 'object' ? { ...characterMods } : null;
    const data = saveManager?.getData?.() || {};
    const weaponUpgrades = data.weaponUpgrades || {};
    const playerUpgrades = data.playerUpgrades || {};

    this.runtime = {};
    this.statsCache = {};

    for (const def of WEAPONS) {
      const stats = computeWeaponStats(
        def,
        weaponUpgrades[def.id],
        playerUpgrades,
        this.characterMods
      );
      stats.fireRateMs = Math.max(45, stats.fireRateMs);
      stats.reloadMs = Math.max(250, stats.reloadMs);
      this.statsCache[def.id] = stats;
      this.runtime[def.id] = {
        mag: stats.magSize,
        reserve: stats.infiniteReserve ? stats.reserveMax : stats.reserveMax
      };
    }

    const desired = data.selectedWeapon || 'pistol';
    this.activeWeaponId = this._isUnlocked(desired) && WEAPON_MAP[desired] ? desired : 'pistol';
    this.reloading = false;
    this.reloadTimerMs = 0;
    this.reloadDurationMs = this.getActiveStats().reloadMs;
    this.fireCooldownMs = 0;
  }

  setCharacterMods(mods = null) {
    this.characterMods = mods && typeof mods === 'object' ? { ...mods } : null;
    this.refreshStats();
    if (!this.reloading) {
      this.reloadDurationMs = this.getActiveStats().reloadMs;
    }
  }

  _isUnlocked(weaponId) {
    if (!WEAPON_MAP[weaponId]) return false;
    if (!this.saveManager) return weaponId === 'pistol';
    if (typeof this.saveManager.isWeaponUnlocked === 'function') {
      return this.saveManager.isWeaponUnlocked(weaponId);
    }
    const unlocked = this.saveManager.getData()?.unlockedWeapons || ['pistol'];
    return unlocked.includes(weaponId);
  }

  refreshStats() {
    const data = this.saveManager?.getData?.() || {};
    const weaponUpgrades = data.weaponUpgrades || {};
    const playerUpgrades = data.playerUpgrades || {};

    for (const def of WEAPONS) {
      const stats = computeWeaponStats(
        def,
        weaponUpgrades[def.id],
        playerUpgrades,
        this.characterMods
      );
      stats.fireRateMs = Math.max(45, stats.fireRateMs);
      stats.reloadMs = Math.max(250, stats.reloadMs);
      this.statsCache[def.id] = stats;
      if (!this.runtime[def.id]) {
        this.runtime[def.id] = { mag: stats.magSize, reserve: stats.reserveMax };
      } else {
        this.runtime[def.id].mag = Math.min(this.runtime[def.id].mag, stats.magSize);
        if (stats.infiniteReserve) {
          this.runtime[def.id].reserve = stats.reserveMax;
        } else {
          this.runtime[def.id].reserve = Math.min(this.runtime[def.id].reserve, stats.reserveMax);
        }
      }
    }
  }

  getActiveWeaponId() {
    return this.activeWeaponId;
  }

  getActiveDef() {
    return WEAPON_MAP[this.activeWeaponId] || WEAPONS[0];
  }

  getActiveStats() {
    return this.statsCache[this.activeWeaponId] || computeWeaponStats(this.getActiveDef());
  }

  getActiveAmmo() {
    const stats = this.getActiveStats();
    const state = this.runtime[this.activeWeaponId] || { mag: 0, reserve: 0 };
    const reloadProgress =
      this.reloading && this.reloadDurationMs > 0
        ? Math.min(1, Math.max(0, 1 - this.reloadTimerMs / this.reloadDurationMs))
        : 0;

    return {
      mag: state.mag,
      magSize: stats.magSize,
      reserve: stats.infiniteReserve ? Infinity : state.reserve,
      reserveRaw: state.reserve,
      reserveMax: stats.reserveMax,
      infiniteReserve: stats.infiniteReserve,
      reloading: this.reloading,
      reloadProgress,
      reloadRemainingMs: this.reloading ? Math.max(0, this.reloadTimerMs) : 0
    };
  }

  switchWeapon(weaponId) {
    if (!WEAPON_MAP[weaponId] || !this._isUnlocked(weaponId)) return false;
    if (weaponId === this.activeWeaponId) return true;

    this.activeWeaponId = weaponId;
    this.reloading = false;
    this.reloadTimerMs = 0;
    this.reloadDurationMs = this.getActiveStats().reloadMs;
    this.fireCooldownMs = Math.min(this.fireCooldownMs, 110);
    return true;
  }

  cycleWeapon(dir = 1) {
    const unlockedIds = WEAPONS.filter((w) => this._isUnlocked(w.id)).map((w) => w.id);
    if (unlockedIds.length === 0) return this.activeWeaponId;
    const idx = Math.max(0, unlockedIds.indexOf(this.activeWeaponId));
    const step = dir < 0 ? -1 : 1;
    const nextIdx = (idx + step + unlockedIds.length) % unlockedIds.length;
    this.switchWeapon(unlockedIds[nextIdx]);
    return this.activeWeaponId;
  }

  canFire() {
    if (this.reloading || this.fireCooldownMs > 0) return false;
    const state = this.runtime[this.activeWeaponId];
    return Boolean(state && state.mag > 0);
  }

  consumeShot() {
    if (this.reloading || this.fireCooldownMs > 0) {
      return { fired: false, empty: false, startedReload: false, spreadAngleRad: 0 };
    }

    const stats = this.getActiveStats();
    const state = this.runtime[this.activeWeaponId];

    if (!state || state.mag <= 0) {
      const startedReload = this.startReload();
      return { fired: false, empty: true, startedReload, spreadAngleRad: 0 };
    }

    state.mag -= 1;
    this.fireCooldownMs = stats.fireRateMs;

    const spreadRad = (stats.spreadDeg * Math.PI) / 180;
    const spreadAngleRad = (Math.random() - 0.5) * spreadRad;

    let startedReload = false;
    if (state.mag <= 0) {
      startedReload = this.startReload();
    }

    return { fired: true, empty: false, startedReload, spreadAngleRad };
  }

  startReload() {
    if (this.reloading) return false;
    const stats = this.getActiveStats();
    const state = this.runtime[this.activeWeaponId];
    if (!state) return false;
    if (state.mag >= stats.magSize) return false;
    if (!stats.infiniteReserve && state.reserve <= 0) return false;

    this.reloading = true;
    this.reloadDurationMs = stats.reloadMs;
    this.reloadTimerMs = stats.reloadMs;
    return true;
  }

  update(dtMs) {
    const dt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
    if (this.fireCooldownMs > 0) {
      this.fireCooldownMs = Math.max(0, this.fireCooldownMs - dt);
    }

    if (!this.reloading) {
      return { finishedReload: false };
    }

    this.reloadTimerMs -= dt;
    if (this.reloadTimerMs > 0) {
      return { finishedReload: false };
    }

    const stats = this.getActiveStats();
    const state = this.runtime[this.activeWeaponId];
    if (state) {
      const needed = Math.max(0, stats.magSize - state.mag);
      if (stats.infiniteReserve) {
        state.mag += needed;
      } else {
        const take = Math.min(needed, state.reserve);
        state.mag += take;
        state.reserve -= take;
      }
    }

    this.reloading = false;
    this.reloadTimerMs = 0;
    return { finishedReload: true };
  }

  addAmmoPercent(pct = 0.35, ammoMult = 1.0) {
    const safePct = Number.isFinite(pct) && pct > 0 ? pct : 0;
    const safeMult = Number.isFinite(ammoMult) && ammoMult > 0 ? ammoMult : 1.0;
    if (safePct <= 0) return;

    for (const def of WEAPONS) {
      if (!this._isUnlocked(def.id)) continue;
      const stats = this.statsCache[def.id];
      const state = this.runtime[def.id];
      if (!stats || !state || stats.infiniteReserve) continue;

      const grant = Math.max(1, Math.ceil(stats.reserveMax * safePct * safeMult));
      state.reserve = Math.min(stats.reserveMax, state.reserve + grant);
    }
  }

  getInventorySnapshot() {
    return WEAPONS.map((def) => {
      const stats = this.statsCache[def.id] || computeWeaponStats(def);
      const state = this.runtime[def.id] || { mag: 0, reserve: 0 };
      const unlocked = this._isUnlocked(def.id);
      const active = def.id === this.activeWeaponId;
      return {
        id: def.id,
        name: def.name,
        shortName: def.shortName,
        texture: def.texture,
        unlocked,
        active,
        mag: state.mag,
        magSize: stats.magSize,
        reserve: stats.infiniteReserve ? Infinity : state.reserve,
        reserveRaw: state.reserve,
        reserveMax: stats.reserveMax,
        infiniteReserve: stats.infiniteReserve,
        reloading: active ? this.reloading : false
      };
    });
  }
}

export default WeaponSystem;
