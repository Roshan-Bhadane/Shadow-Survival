// Pure ES module wave progression director: tiers, scripted survival cadence,
// campaign mission overrides, endless modifiers, scaling formulas, and biome-aware composition.
// Zero Phaser imports so it stays fully testable in Node.

export const DEFAULT_BOSS_ROTATION = Object.freeze(['butcher', 'plague', 'juggernaut']);

export const TIERS = Object.freeze({
  1: Object.freeze({ id: 1, name: 'OUTBREAK', label: 'TIER I — OUTBREAK', colorHex: '#ffb347' }),
  2: Object.freeze({ id: 2, name: 'ESCALATION', label: 'TIER II — ESCALATION', colorHex: '#ff8a4c' }),
  3: Object.freeze({ id: 3, name: 'CONTAINMENT', label: 'TIER III — CONTAINMENT', colorHex: '#ff5252' }),
  4: Object.freeze({ id: 4, name: 'ENDLESS OVERRUN', label: 'TIER IV — ENDLESS OVERRUN', colorHex: '#da77f2' })
});

export const ENDLESS_MODIFIERS = Object.freeze([
  Object.freeze({
    id: 'sprint_pack',
    label: 'SPRINT PACK',
    colorHex: '#74c0fc',
    weights: Object.freeze({ walker: 0.14, runner: 0.50, toxic: 0.14, tank: 0.10, elite: 0.12 }),
    speedMult: 1.16,
    coinMult: 1.10,
    waveSizeMult: 1.05,
    spawnIntervalMult: 0.86,
    isRecovery: false,
    recoveryDrops: 0
  }),
  Object.freeze({
    id: 'acid_barrage',
    label: 'ACID BARRAGE',
    colorHex: '#94d82d',
    weights: Object.freeze({ walker: 0.14, runner: 0.16, toxic: 0.44, tank: 0.14, elite: 0.12 }),
    speedMult: 1.0,
    coinMult: 1.15,
    waveSizeMult: 1.0,
    spawnIntervalMult: 0.96,
    isRecovery: false,
    recoveryDrops: 0
  }),
  Object.freeze({
    id: 'iron_wall',
    label: 'IRON WALL',
    colorHex: '#ffb347',
    weights: Object.freeze({ walker: 0.14, runner: 0.14, toxic: 0.16, tank: 0.34, elite: 0.22 }),
    speedMult: 0.96,
    coinMult: 1.20,
    waveSizeMult: 0.92,
    spawnIntervalMult: 1.04,
    isRecovery: false,
    recoveryDrops: 0
  }),
  Object.freeze({
    id: 'blood_moon',
    label: 'BLOOD MOON',
    colorHex: '#ff5252',
    weights: Object.freeze({ walker: 0.16, runner: 0.30, toxic: 0.18, tank: 0.16, elite: 0.20 }),
    speedMult: 1.10,
    coinMult: 1.35,
    waveSizeMult: 1.12,
    spawnIntervalMult: 0.88,
    isRecovery: false,
    recoveryDrops: 0
  }),
  Object.freeze({
    id: 'supply_drop',
    label: 'SUPPLY DROP',
    colorHex: '#69db7c',
    weights: Object.freeze({ walker: 0.38, runner: 0.24, toxic: 0.16, tank: 0.12, elite: 0.10 }),
    speedMult: 0.95,
    coinMult: 1.20,
    waveSizeMult: 0.78,
    spawnIntervalMult: 1.18,
    isRecovery: true,
    recoveryDrops: 3
  })
]);

const ENDLESS_MODIFIER_BY_ID = Object.freeze(
  ENDLESS_MODIFIERS.reduce((acc, mod) => {
    acc[mod.id] = mod;
    return acc;
  }, {})
);

const MAP_SIGNATURE_BOSS = Object.freeze({
  city: 'butcher',
  forest: 'plague',
  military: 'juggernaut'
});

const ENEMY_ARCHETYPE_ORDER = ['walker', 'runner', 'toxic', 'tank', 'elite'];

export function getTierForWave(waveNum = 1) {
  const w = Math.max(1, Math.floor(Number.isFinite(waveNum) ? waveNum : 1));
  if (w <= 5) return TIERS[1];
  if (w <= 10) return TIERS[2];
  if (w <= 15) return TIERS[3];
  return TIERS[4];
}

export function getBossRotationForMap(mapId = 'city', mapBossId = null) {
  const candidate =
    mapBossId && DEFAULT_BOSS_ROTATION.includes(mapBossId)
      ? mapBossId
      : MAP_SIGNATURE_BOSS[mapId] || 'butcher';
  const startIdx = DEFAULT_BOSS_ROTATION.indexOf(candidate);
  if (startIdx <= 0) return [...DEFAULT_BOSS_ROTATION];
  return [
    ...DEFAULT_BOSS_ROTATION.slice(startIdx),
    ...DEFAULT_BOSS_ROTATION.slice(0, startIdx)
  ];
}

export const MAX_BASE_ZOMBIE_HP_MULT = 6.0;
export const MAX_BASE_BOSS_HP_MULT = 6.0;

export function computeZombieHpMult(waveNum = 1, difficultyMult = 1.0) {
  const w = Math.max(1, Number.isFinite(waveNum) ? waveNum : 1);
  const diff = Number.isFinite(difficultyMult) && difficultyMult > 0 ? difficultyMult : 1.0;
  let base;
  if (w <= 15) {
    base = 1 + (w - 1) * 0.14;
  } else if (w <= 30) {
    base = 1 + 14 * 0.14 + (w - 15) * 0.09;
  } else {
    base = 1 + 14 * 0.14 + 15 * 0.09 + (w - 30) * 0.06;
  }
  return Math.min(MAX_BASE_ZOMBIE_HP_MULT, base) * diff;
}

export function computeEnemyDamageMult(waveNum = 1) {
  const w = Math.max(1, Number.isFinite(waveNum) ? waveNum : 1);
  if (w <= 5) return 1.0;
  return Math.min(1.85, 1 + (w - 5) * 0.03);
}

export function computeZombieSpeedMult(waveNum = 1) {
  const w = Math.max(1, Number.isFinite(waveNum) ? waveNum : 1);
  return Math.min(1.45, 1 + Math.max(0, w - 1) * 0.035);
}

export function computeBossHpMult(waveNum = 1, difficultyMult = 1.0) {
  const w = Math.max(1, Number.isFinite(waveNum) ? waveNum : 1);
  const diff = Number.isFinite(difficultyMult) && difficultyMult > 0 ? difficultyMult : 1.0;
  let base;
  if (w <= 15) {
    base = 1 + Math.max(0, w - 3) * 0.12;
  } else {
    base = 1 + 12 * 0.12 + (w - 15) * 0.08;
  }
  return Math.min(MAX_BASE_BOSS_HP_MULT, base) * diff;
}

export function computeBossSpeedMult(waveNum = 1) {
  const w = Math.max(1, Number.isFinite(waveNum) ? waveNum : 1);
  return Math.min(1.22, 1 + Math.floor(Math.max(0, w - 5) / 5) * 0.04);
}

export function computeRewardMult(waveNum = 1) {
  const w = Math.max(1, Number.isFinite(waveNum) ? waveNum : 1);
  return Math.min(2.0, 1 + Math.max(0, w - 1) * 0.04);
}

function makeBaseDescriptor(wave, mapId, mode, tier) {
  return {
    wave,
    mode,
    mapId,
    tier,
    tierId: tier.id,
    tierLabel: tier.label,
    tierColorHex: tier.colorHex,
    eventType: 'standard',
    eventLabel: 'INCOMING HORDE',
    eventColorHex: tier.colorHex,
    waveSizeMult: 1.0,
    explicitWaveSize: null,
    spawnIntervalMult: 1.0,
    miniBosses: [],
    isBossWave: false,
    bossId: null,
    enrageEnabled: false,
    escortCap: 0,
    escortIntervalMs: 4800,
    isRecovery: false,
    recoveryDrops: 0,
    modifier: null,
    modifierLabel: null,
    modifierColorHex: null,
    speedMultExtra: 1.0,
    coinMultExtra: 1.0,
    weightOverrides: null
  };
}

function pickNextEndlessModifier(waveNum, prevModifier, isBossWave, rng) {
  const rand = typeof rng === 'function' ? rng : Math.random;
  // W16, W21, W26... prefer supply_drop when not repeating consecutively
  if (!isBossWave && waveNum % 5 === 1 && prevModifier !== 'supply_drop') {
    return ENDLESS_MODIFIER_BY_ID.supply_drop;
  }

  const pool = ENDLESS_MODIFIERS.filter((mod) => {
    if (mod.id === prevModifier) return false;
    if (isBossWave && mod.id === 'supply_drop') return false;
    return true;
  });

  if (pool.length === 0) return ENDLESS_MODIFIERS[0];
  const idx = Math.floor(Math.max(0, Math.min(0.999999, rand())) * pool.length);
  return pool[idx];
}

function getCampaignWaveDescriptor(wave, mapId, mission, tier) {
  const desc = makeBaseDescriptor(wave, mapId, 'campaign', tier);
  const targetWaves = mission?.wavesToClear || 3;
  const isFinalWave = wave >= targetWaves;
  const isBoss = Boolean(mission?.bossWave && isFinalWave);
  const missionId = mission?.id || '';

  if (missionId === 'm5') {
    // Sector 09 Breach: defense against genuine elite hordes (22%-30% elite on W2-W4!)
    if (wave === 1) {
      desc.eventType = 'outbreak';
      desc.eventLabel = 'PERIMETER BREACH';
      desc.eventColorHex = '#74c0fc';
      desc.explicitWaveSize = 12;
      desc.weightOverrides = { walker: 0.48, runner: 0.28, toxic: 0.12, tank: 0.04, elite: 0.08 };
      return desc;
    }
    if (wave === 2) {
      desc.eventType = 'elite_horde';
      desc.eventLabel = 'ELITE VANGUARD';
      desc.eventColorHex = '#ff8a4c';
      desc.waveSizeMult = 1.02;
      desc.weightOverrides = { walker: 0.24, runner: 0.22, toxic: 0.16, tank: 0.14, elite: 0.24 };
      return desc;
    }
    if (wave === 3) {
      desc.eventType = 'elite_horde';
      desc.eventLabel = 'ELITE ASSAULT';
      desc.eventColorHex = '#ff5252';
      desc.waveSizeMult = 1.06;
      desc.weightOverrides = { walker: 0.20, runner: 0.20, toxic: 0.14, tank: 0.18, elite: 0.28 };
      return desc;
    }
    desc.eventType = 'elite_horde';
    desc.eventLabel = 'SECTOR 09 ELITE SWARM';
    desc.eventColorHex = '#ff5252';
    desc.waveSizeMult = 1.08;
    desc.miniBosses = ['alpha_elite'];
    desc.weightOverrides = { walker: 0.18, runner: 0.18, toxic: 0.14, tank: 0.20, elite: 0.30 };
    return desc;
  }

  if (isBoss) {
    const bossId = mission?.bossId || MAP_SIGNATURE_BOSS[mapId] || 'butcher';
    desc.eventType = 'major_boss';
    desc.eventLabel = 'MISSION TARGET DETECTED';
    desc.eventColorHex = '#ff5252';
    desc.isBossWave = true;
    desc.bossId = bossId;
    desc.enrageEnabled = true;
    desc.escortCap = missionId === 'm6' ? 8 : 6;
    desc.escortIntervalMs = missionId === 'm6' ? 4600 : 5200;
    desc.waveSizeMult = 0.68;
    return desc;
  }

  if (wave === 1) {
    desc.eventType = 'outbreak';
    desc.eventLabel = 'FIRST CONTACT';
    desc.explicitWaveSize = 10;
    desc.weightOverrides = { walker: 0.8, runner: 0.2, toxic: 0, tank: 0, elite: 0 };
    return desc;
  }
  if (wave === 2) {
    desc.eventType = 'toxic_intro';
    desc.eventLabel = 'TOXIC CONTACT';
    desc.eventColorHex = '#94d82d';
    desc.waveSizeMult = 0.96;
    desc.weightOverrides = { walker: 0.54, runner: 0.26, toxic: 0.2, tank: 0, elite: 0 };
    return desc;
  }
  if (wave === 3) {
    if (missionId === 'm6') {
      desc.eventType = 'armored_column';
      desc.eventLabel = 'ARMORED PERIMETER';
      desc.eventColorHex = '#ff8a4c';
      desc.weightOverrides = { walker: 0.22, runner: 0.16, toxic: 0.16, tank: 0.26, elite: 0.20 };
    } else {
      desc.eventType = 'tank_intro';
      desc.eventLabel = 'HEAVY INFECTED';
      desc.eventColorHex = '#ff8a4c';
      desc.weightOverrides = { walker: 0.42, runner: 0.24, toxic: 0.16, tank: 0.18, elite: 0 };
    }
    return desc;
  }
  if (missionId === 'm3' && isFinalWave) {
    desc.eventType = 'mini_boss';
    desc.eventLabel = 'FOREST ALPHA BRUTE';
    desc.eventColorHex = '#ffb347';
    desc.miniBosses = ['alpha_brute'];
    desc.waveSizeMult = 0.95;
    return desc;
  }

  desc.eventType = 'horde_assault';
  desc.eventLabel = 'FINAL ASSAULT';
  return desc;
}

export function getWaveDescriptor(
  waveNum = 1,
  mapId = 'city',
  mode = 'survival',
  mission = null,
  prevModifier = null,
  mapBossId = null,
  rng = Math.random
) {
  const wave = Math.max(1, Math.floor(Number.isFinite(waveNum) ? waveNum : 1));
  const safeMapId = mapId || mission?.mapId || 'city';
  const safeMode = mode === 'campaign' ? 'campaign' : 'survival';
  const tier = getTierForWave(wave);

  if (safeMode === 'campaign') {
    return getCampaignWaveDescriptor(wave, safeMapId, mission, tier);
  }

  const rotation = getBossRotationForMap(safeMapId, mapBossId);
  const desc = makeBaseDescriptor(wave, safeMapId, safeMode, tier);

  // Scripted Survival W1-W15
  switch (wave) {
    case 1:
      desc.eventType = 'outbreak';
      desc.eventLabel = 'BASIC OUTBREAK';
      desc.explicitWaveSize = 10;
      desc.weightOverrides = { walker: 0.80, runner: 0.20, toxic: 0, tank: 0, elite: 0 };
      return desc;
    case 2:
      desc.eventType = 'toxic_intro';
      desc.eventLabel = 'TOXIC INTRODUCTION';
      desc.eventColorHex = '#94d82d';
      desc.waveSizeMult = 0.96;
      desc.weightOverrides = { walker: 0.56, runner: 0.24, toxic: 0.20, tank: 0, elite: 0 };
      return desc;
    case 3:
      desc.eventType = 'tank_intro';
      desc.eventLabel = 'TANK INTRODUCTION';
      desc.eventColorHex = '#ff8a4c';
      desc.waveSizeMult = 0.95;
      desc.weightOverrides = { walker: 0.44, runner: 0.22, toxic: 0.16, tank: 0.18, elite: 0 };
      return desc;
    case 4:
      desc.eventType = 'mini_boss';
      desc.eventLabel = 'FIRST MINI-BOSS: ALPHA BRUTE';
      desc.eventColorHex = '#ffb347';
      desc.miniBosses = ['alpha_brute'];
      desc.waveSizeMult = 0.92;
      return desc;
    case 5:
      desc.eventType = 'major_boss';
      desc.eventLabel = 'MAP SIGNATURE BOSS';
      desc.eventColorHex = '#ff5252';
      desc.isBossWave = true;
      desc.bossId = rotation[0];
      desc.enrageEnabled = true;
      desc.escortCap = 6;
      desc.escortIntervalMs = 5200;
      desc.waveSizeMult = 0.65;
      return desc;
    case 6:
      desc.eventType = 'recovery';
      desc.eventLabel = 'RECOVERY & SUPPLY';
      desc.eventColorHex = '#69db7c';
      desc.isRecovery = true;
      desc.recoveryDrops = 2;
      desc.waveSizeMult = 0.72;
      desc.spawnIntervalMult = 1.25;
      desc.weightOverrides = { walker: 0.52, runner: 0.28, toxic: 0.12, tank: 0.08, elite: 0 };
      return desc;
    case 7:
      desc.eventType = 'runner_surge';
      desc.eventLabel = 'RUNNER SURGE';
      desc.eventColorHex = '#74c0fc';
      desc.waveSizeMult = 1.08;
      desc.spawnIntervalMult = 0.82;
      desc.weightOverrides = { walker: 0.20, runner: 0.54, toxic: 0.14, tank: 0.06, elite: 0.06 };
      return desc;
    case 8:
      desc.eventType = 'toxic_siege';
      desc.eventLabel = 'TOXIC SIEGE';
      desc.eventColorHex = '#94d82d';
      desc.waveSizeMult = 1.0;
      desc.weightOverrides = { walker: 0.20, runner: 0.16, toxic: 0.36, tank: 0.20, elite: 0.08 };
      return desc;
    case 9:
      desc.eventType = 'mini_boss';
      desc.eventLabel = 'TWIN MINI-BOSS: ALPHA ELITES';
      desc.eventColorHex = '#ff5252';
      desc.miniBosses = ['alpha_elite', 'alpha_elite'];
      desc.waveSizeMult = 0.92;
      return desc;
    case 10:
      desc.eventType = 'major_boss';
      desc.eventLabel = 'MAJOR BOSS — ENRAGE ACTIVE';
      desc.eventColorHex = '#ff5252';
      desc.isBossWave = true;
      desc.bossId = rotation[1];
      desc.enrageEnabled = true;
      desc.escortCap = 8;
      desc.escortIntervalMs = 4600;
      desc.waveSizeMult = 0.70;
      return desc;
    case 11:
      desc.eventType = 'recovery';
      desc.eventLabel = 'RECOVERY & CONTAINMENT';
      desc.eventColorHex = '#69db7c';
      desc.isRecovery = true;
      desc.recoveryDrops = 3;
      desc.waveSizeMult = 0.70;
      desc.spawnIntervalMult = 1.22;
      desc.weightOverrides = { walker: 0.44, runner: 0.24, toxic: 0.14, tank: 0.10, elite: 0.08 };
      return desc;
    case 12:
      desc.eventType = 'toxic_tide';
      desc.eventLabel = 'TOXIC TIDE';
      desc.eventColorHex = '#94d82d';
      desc.waveSizeMult = 1.05;
      desc.weightOverrides = { walker: 0.16, runner: 0.16, toxic: 0.44, tank: 0.14, elite: 0.10 };
      return desc;
    case 13:
      desc.eventType = 'armored_column';
      desc.eventLabel = 'ARMORED COLUMN';
      desc.eventColorHex = '#ffb347';
      desc.waveSizeMult = 0.95;
      desc.weightOverrides = { walker: 0.16, runner: 0.14, toxic: 0.14, tank: 0.32, elite: 0.24 };
      return desc;
    case 14:
      desc.eventType = 'horde_assault';
      desc.eventLabel = 'APEX HORDE ASSAULT';
      desc.eventColorHex = '#ff5252';
      desc.waveSizeMult = 1.12;
      desc.spawnIntervalMult = 0.85;
      desc.miniBosses = ['alpha_brute', 'alpha_elite'];
      return desc;
    case 15:
      desc.eventType = 'major_boss';
      desc.eventLabel = 'FINALE BOSS — FULL CONTAINMENT';
      desc.eventColorHex = '#ff5252';
      desc.isBossWave = true;
      desc.bossId = rotation[2];
      desc.enrageEnabled = true;
      desc.escortCap = 10;
      desc.escortIntervalMs = 4200;
      desc.waveSizeMult = 0.74;
      return desc;
    default:
      break;
  }

  // Endless Overrun (W16+)
  const isBoss = wave % 5 === 0;
  const mod = pickNextEndlessModifier(wave, prevModifier, isBoss, rng);

  desc.modifier = mod.id;
  desc.modifierLabel = mod.label;
  desc.modifierColorHex = mod.colorHex;
  desc.speedMultExtra = mod.speedMult;
  desc.coinMultExtra = mod.coinMult;
  desc.weightOverrides = mod.weights;

  if (isBoss) {
    const bossIdx = Math.max(0, Math.floor(wave / 5) - 1) % rotation.length;
    desc.eventType = 'major_boss';
    desc.eventLabel = `OVERRUN BOSS — ${mod.label}`;
    desc.eventColorHex = '#ff5252';
    desc.isBossWave = true;
    desc.bossId = rotation[bossIdx];
    desc.enrageEnabled = true;
    desc.escortCap = 10;
    desc.escortIntervalMs = 4000;
    desc.waveSizeMult = 0.72 * mod.waveSizeMult;
    desc.spawnIntervalMult = mod.spawnIntervalMult;
    return desc;
  }

  desc.eventType = mod.id;
  desc.eventLabel = mod.label;
  desc.eventColorHex = mod.colorHex;
  desc.waveSizeMult = mod.waveSizeMult;
  desc.spawnIntervalMult = mod.spawnIntervalMult;
  desc.isRecovery = Boolean(mod.isRecovery);
  desc.recoveryDrops = mod.recoveryDrops || 0;

  // Every 4th endless wave builds up pressure ahead of the boss wave
  if (wave % 5 === 4) {
    desc.miniBosses = ['alpha_brute', 'alpha_elite'];
  }

  return desc;
}

function pickFromWeights(weights, rng) {
  let total = 0;
  for (const key of ENEMY_ARCHETYPE_ORDER) {
    const w = weights[key];
    if (typeof w === 'number' && w > 0) total += w;
  }
  if (total <= 0) return 'walker';

  const roll = Math.max(0, Math.min(0.999999, rng())) * total;
  let acc = 0;
  for (const key of ENEMY_ARCHETYPE_ORDER) {
    const w = weights[key];
    if (typeof w === 'number' && w > 0) {
      acc += w;
      if (roll < acc) return key;
    }
  }
  return 'walker';
}

export function pickEventEnemyType(
  waveNum = 1,
  mapId = 'city',
  descriptor = null,
  spawnManagerPickFn = null,
  rng = Math.random
) {
  const rand = typeof rng === 'function' ? rng : Math.random;

  if (descriptor?.weightOverrides) {
    return pickFromWeights(descriptor.weightOverrides, rand);
  }

  if (typeof spawnManagerPickFn === 'function') {
    return spawnManagerPickFn(waveNum, mapId);
  }

  // Fallback if caller omitted SpawnManager.pickZombieType
  const r = rand();
  if (waveNum <= 1) return r < 0.8 ? 'walker' : 'runner';
  if (waveNum === 2) return r < 0.58 ? 'walker' : r < 0.85 ? 'runner' : 'toxic';
  if (waveNum === 3) return r < 0.44 ? 'walker' : r < 0.70 ? 'runner' : r < 0.86 ? 'toxic' : 'tank';
  if (waveNum === 4) return r < 0.32 ? 'walker' : r < 0.56 ? 'runner' : r < 0.74 ? 'toxic' : r < 0.88 ? 'tank' : 'elite';
  if (r < 0.24) return 'walker';
  if (r < 0.46) return 'runner';
  if (r < 0.66) return 'toxic';
  if (r < 0.84) return 'tank';
  return 'elite';
}
