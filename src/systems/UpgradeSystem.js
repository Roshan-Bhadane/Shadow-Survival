// Pure upgrade cost and effective weapon/player stat computation helpers.

import { PLAYER_UPGRADES, WEAPON_UPGRADE_STATS } from '../config.js';
import { clamp } from '../utils/math.js';

const WEAPON_STAT_MAP = Object.fromEntries(WEAPON_UPGRADE_STATS.map((s) => [s.id, s]));
const PLAYER_STAT_MAP = Object.fromEntries(PLAYER_UPGRADES.map((s) => [s.id, s]));

export function getWeaponStatDef(statId) {
  return WEAPON_STAT_MAP[statId] || null;
}

export function getPlayerStatDef(statId) {
  return PLAYER_STAT_MAP[statId] || null;
}

export function getWeaponUpgradeCost(statId, currentLevel = 0) {
  const def = WEAPON_STAT_MAP[statId];
  if (!def) return null;
  const lvl = Math.max(0, Math.floor(Number.isFinite(currentLevel) ? currentLevel : 0));
  if (lvl >= def.maxLevel) return null;
  return def.baseCost + lvl * def.stepCost;
}

export function getPlayerUpgradeCost(statId, currentLevel = 0) {
  const def = PLAYER_STAT_MAP[statId];
  if (!def) return null;
  const lvl = Math.max(0, Math.floor(Number.isFinite(currentLevel) ? currentLevel : 0));
  if (lvl >= def.maxLevel) return null;
  return def.baseCost + lvl * def.stepCost;
}

function getSafeLevel(map, statId, maxLevel) {
  if (!map || typeof map !== 'object') return 0;
  const raw = map[statId];
  if (!Number.isFinite(raw)) return 0;
  return Math.floor(clamp(raw, 0, maxLevel));
}

export function getPlayerBonusStats(playerUpgrades = {}) {
  const hpDef = PLAYER_STAT_MAP.maxHealth;
  const spdDef = PLAYER_STAT_MAP.moveSpeed;
  const ammoDef = PLAYER_STAT_MAP.ammoBonus;

  const hpLvl = getSafeLevel(playerUpgrades, 'maxHealth', hpDef.maxLevel);
  const spdLvl = getSafeLevel(playerUpgrades, 'moveSpeed', spdDef.maxLevel);
  const ammoLvl = getSafeLevel(playerUpgrades, 'ammoBonus', ammoDef.maxLevel);

  return {
    maxHealth: 100 + hpLvl * hpDef.bonus,
    moveSpeedMult: Number((1 + spdLvl * spdDef.bonus).toFixed(4)),
    ammoBonusMult: Number((1 + ammoLvl * ammoDef.bonus).toFixed(4))
  };
}

export function computeWeaponStats(weaponDef, weaponUpgrades = {}, playerUpgrades = {}, characterMods = null) {
  const dmgDef = WEAPON_STAT_MAP.damage;
  const rateDef = WEAPON_STAT_MAP.fireRate;
  const magDef = WEAPON_STAT_MAP.magazine;
  const reloadDef = WEAPON_STAT_MAP.reload;
  const accDef = WEAPON_STAT_MAP.accuracy;
  const ammoDef = PLAYER_STAT_MAP.ammoBonus;

  const dmgLvl = getSafeLevel(weaponUpgrades, 'damage', dmgDef.maxLevel);
  const rateLvl = getSafeLevel(weaponUpgrades, 'fireRate', rateDef.maxLevel);
  const magLvl = getSafeLevel(weaponUpgrades, 'magazine', magDef.maxLevel);
  const reloadLvl = getSafeLevel(weaponUpgrades, 'reload', reloadDef.maxLevel);
  const accLvl = getSafeLevel(weaponUpgrades, 'accuracy', accDef.maxLevel);
  const ammoLvl = getSafeLevel(playerUpgrades, 'ammoBonus', ammoDef.maxLevel);

  const charDmgMult =
    characterMods && Number.isFinite(characterMods.damageMult) && characterMods.damageMult > 0
      ? characterMods.damageMult
      : 1;
  const charRateMult =
    characterMods && Number.isFinite(characterMods.fireRateMult) && characterMods.fireRateMult > 0
      ? characterMods.fireRateMult
      : 1;
  const charReloadMult =
    characterMods && Number.isFinite(characterMods.reloadMult) && characterMods.reloadMult > 0
      ? characterMods.reloadMult
      : 1;
  const charSpreadMult =
    characterMods && Number.isFinite(characterMods.spreadMult) && characterMods.spreadMult > 0
      ? characterMods.spreadMult
      : 1;

  const damage = Math.max(
    1,
    Math.round(weaponDef.damage * (1 + dmgLvl * dmgDef.multPerLvl) * charDmgMult)
  );
  const fireRateMs = Math.max(
    45,
    Math.round((weaponDef.fireRateMs / (1 + rateLvl * rateDef.multPerLvl)) * charRateMult)
  );
  const magSize = Math.max(1, Math.round(weaponDef.magSize * (1 + magLvl * magDef.multPerLvl)));
  const reloadMs = Math.max(
    250,
    Math.round((weaponDef.reloadMs / (1 + reloadLvl * reloadDef.multPerLvl)) * charReloadMult)
  );
  const spreadDeg = Math.max(
    0.15,
    Number(
      (weaponDef.spreadDeg * Math.pow(1 - accDef.multPerLvl, accLvl) * charSpreadMult).toFixed(3)
    )
  );

  const infiniteReserve = Boolean(weaponDef.infiniteReserve);
  const reserveMax = infiniteReserve
    ? weaponDef.reserveStart
    : Math.max(magSize, Math.round(weaponDef.reserveStart * (1 + ammoLvl * ammoDef.bonus)));

  return {
    damage,
    fireRateMs,
    magSize,
    reloadMs,
    spreadDeg,
    reserveMax,
    pellets: weaponDef.pellets || 1,
    pierce: weaponDef.pierce || 1,
    projectileSpeed: weaponDef.projectileSpeed,
    range: weaponDef.range,
    autoFire: Boolean(weaponDef.autoFire),
    infiniteReserve
  };
}
