// Pure character class passive & active ability definitions and stat helpers.
// Zero Phaser imports — safe for Node unit tests and browser gameplay alike.

export const ACTIVE_ABILITY_KEY = 'Space';
export const ACTIVE_ABILITY_LABEL = 'SPACE';

/**
 * Returns device-appropriate label prefix for triggering active survivor abilities.
 */
export function getAbilityHintPrefix(isTouch = false) {
  return isTouch ? 'TAP:' : '[SPACE]';
}

export const CHARACTER_ABILITIES = {
  default: {
    id: 'default',
    name: 'FIELD SURVIVOR',
    className: 'SCAVENGER',
    accentColor: 0x7c8b68,
    accentHex: '#a3cf62',
    passive: {
      name: 'SCAVENGER',
      summary: '+20% coins, +15% ammo pickups, +15px magnet radius',
      coinMult: 1.20,
      ammoPickupMult: 1.15,
      pickupRadiusBonus: 15,
      damageMult: 1.0,
      reloadMult: 1.0,
      spreadMult: 1.0,
      fireRateMult: 1.0,
      moveSpeedBonus: 0,
      buffDurationMult: 1.0,
      healMult: 1.0,
      invulnMs: 280,
      critChance: 0,
      critMult: 1.0,
      dodgeChance: 0
    },
    active: {
      id: 'supply_flare',
      name: 'SUPPLY FLARE',
      shortName: 'FLARE',
      summary: 'Drops health (<60% HP) or ammo nearby (1/wave)',
      cooldownMs: 45000,
      durationMs: 0,
      maxPerWave: 1
    }
  },

  soldier: {
    id: 'soldier',
    name: 'TACTICAL SOLDIER',
    className: 'VANGUARD',
    accentColor: 0x4dabf7,
    accentHex: '#74c0fc',
    passive: {
      name: 'COMBAT TRAINING',
      summary: '+8% dmg, -15% reload, -12% spread',
      coinMult: 1.0,
      ammoPickupMult: 1.0,
      pickupRadiusBonus: 0,
      damageMult: 1.08,
      reloadMult: 0.85,
      spreadMult: 0.88,
      fireRateMult: 1.0,
      moveSpeedBonus: 0,
      buffDurationMult: 1.0,
      healMult: 1.0,
      invulnMs: 280,
      critChance: 0,
      critMult: 1.0,
      dodgeChance: 0
    },
    active: {
      id: 'steady_stance',
      name: 'STEADY STANCE',
      shortName: 'STANCE',
      summary: '+15% fire rate, -35% spread, -20% speed (3.5s)',
      cooldownMs: 22000,
      durationMs: 3500,
      activeFireRateMult: 1 / 1.15,
      activeSpreadMult: 0.65,
      activeMoveSpeedMult: 0.80
    }
  },

  scout: {
    id: 'scout',
    name: 'DESERT SCOUT',
    className: 'PATHFINDER',
    accentColor: 0xf08c00,
    accentHex: '#ffb347',
    passive: {
      name: 'SURVIVAL INSTINCT',
      summary: '+8% speed, +25% buff duration, +20% heal',
      coinMult: 1.0,
      ammoPickupMult: 1.0,
      pickupRadiusBonus: 0,
      damageMult: 1.0,
      reloadMult: 1.0,
      spreadMult: 1.0,
      fireRateMult: 1.0,
      moveSpeedBonus: 0.08,
      buffDurationMult: 1.25,
      healMult: 1.20,
      invulnMs: 280,
      critChance: 0,
      critMult: 1.0,
      dodgeChance: 0
    },
    active: {
      id: 'adrenaline_surge',
      name: 'ADRENALINE SURGE',
      shortName: 'SURGE',
      summary: '+25% speed & clears slows (2.5s)',
      cooldownMs: 26000,
      durationMs: 2500,
      activeMoveSpeedMult: 1.25,
      clearsSlow: true
    }
  },

  operative: {
    id: 'operative',
    name: 'NIGHT OPERATIVE',
    className: 'INFILTRATOR',
    accentColor: 0xff4d4d,
    accentHex: '#ff6b6b',
    passive: {
      name: 'SHADOW REFLEX',
      summary: '420ms i-frames, 10% crit (1.45x), 12% dodge vs zombies',
      coinMult: 1.0,
      ammoPickupMult: 1.0,
      pickupRadiusBonus: 0,
      damageMult: 1.0,
      reloadMult: 1.0,
      spreadMult: 1.0,
      fireRateMult: 1.0,
      moveSpeedBonus: 0,
      buffDurationMult: 1.0,
      healMult: 1.0,
      invulnMs: 420,
      critChance: 0.10,
      critMult: 1.45,
      dodgeChance: 0.12
    },
    active: {
      id: 'phase_step',
      name: 'PHASE STEP',
      shortName: 'PHASE',
      summary: '120px wall-safe dash with 260ms i-frames',
      cooldownMs: 10000,
      durationMs: 260,
      dashDistance: 120
    }
  }
};

/**
 * Returns the ability definition for a character ID, normalizing invalid IDs to 'default'.
 */
export function getCharacterAbility(characterId) {
  if (typeof characterId === 'string' && Object.prototype.hasOwnProperty.call(CHARACTER_ABILITIES, characterId)) {
    return CHARACTER_ABILITIES[characterId];
  }
  return CHARACTER_ABILITIES.default;
}

/**
 * Returns a shallow copy of the passive modifiers for the given character ID.
 */
export function getCharacterPassiveMods(characterId) {
  return { ...getCharacterAbility(characterId).passive };
}

/**
 * Combines passive weapon modifiers with any active ability modifiers
 * (e.g., Tactical Soldier's Steady Stance while activeAbilityTimerMs > 0).
 */
export function getEffectiveWeaponMods(characterId, activeAbilityTimerMs = 0) {
  const ability = getCharacterAbility(characterId);
  const passive = ability.passive;
  const active = ability.active;
  const isActive = Number.isFinite(activeAbilityTimerMs) && activeAbilityTimerMs > 0;

  let damageMult = passive.damageMult;
  let reloadMult = passive.reloadMult;
  let spreadMult = passive.spreadMult;
  let fireRateMult = passive.fireRateMult;

  if (isActive) {
    if (Number.isFinite(active.activeFireRateMult) && active.activeFireRateMult > 0) {
      fireRateMult *= active.activeFireRateMult;
    }
    if (Number.isFinite(active.activeSpreadMult) && active.activeSpreadMult > 0) {
      spreadMult *= active.activeSpreadMult;
    }
    if (Number.isFinite(active.activeDamageMult) && active.activeDamageMult > 0) {
      damageMult *= active.activeDamageMult;
    }
    if (Number.isFinite(active.activeReloadMult) && active.activeReloadMult > 0) {
      reloadMult *= active.activeReloadMult;
    }
  }

  return {
    damageMult,
    reloadMult,
    spreadMult,
    fireRateMult,
    ammoPickupMult: passive.ammoPickupMult
  };
}

/**
 * Rolls a controlled critical hit for the given character before 2X DMG buff multiplication.
 * Returns { damage, isCrit }.
 */
export function rollCriticalHit(baseDamage, characterId, rng = Math.random) {
  const dmg = Number.isFinite(baseDamage) && baseDamage > 0 ? baseDamage : 0;
  if (dmg <= 0) {
    return { damage: 0, isCrit: false };
  }

  const passive = getCharacterAbility(characterId).passive;
  const chance = passive.critChance || 0;
  const mult = passive.critMult || 1.0;

  if (chance <= 0 || mult <= 1.0) {
    return { damage: dmg, isCrit: false };
  }

  const roll = typeof rng === 'function' ? rng() : Math.random();
  if (roll < chance) {
    return {
      damage: Math.max(1, Math.round(dmg * mult)),
      isCrit: true
    };
  }

  return { damage: dmg, isCrit: false };
}
