// Centralized contracts, palette, weapons, zombies, bosses, maps, campaign, upgrades, and achievements.

export const GAME_INFO = {
  title: 'SHADOW SURVIVAL',
  tagline: 'THE DEAD ARE COMING. HOW LONG WILL YOU SURVIVE?',
  version: '1.0.0',
  storageKey: 'shadow_survival_save_v1'
};

export const WORLD = {
  width: 1920,
  height: 1280,
  padding: 64
};

export const COLORS = {
  bgVoid: 0x090a0d,
  bgCharcoal: 0x15171c,
  bgPanel: 0x171a21,
  blood: 0xc92a2a,
  bloodHex: '#ff4d4d',
  bloodDark: 0x7a1616,
  amber: 0xf08c00,
  amberHex: '#ffb347',
  olive: 0x5d7a3c,
  oliveHex: '#a3cf62',
  toxic: 0x74b816,
  toxicHex: '#94d82d',
  steel: 0x868e96,
  steelHex: '#adb5bd',
  bone: 0xe8e6e1,
  boneHex: '#e8e6e1',
  muted: 0x9aa0a6,
  mutedHex: '#9aa0a6',
  cyan: 0x4dabf7,
  cyanHex: '#74c0fc',
  gold: 0xfcc419,
  goldHex: '#ffd43b',
  danger: 0xe03131,
  dangerHex: '#ff5252',
  green: 0x40c057,
  greenHex: '#69db7c'
};

export const FONTS = {
  display: "'Oswald', 'Arial Narrow', 'Segoe UI', system-ui, sans-serif",
  body: "'Segoe UI', system-ui, -apple-system, sans-serif"
};

// 5 distinct weapons
export const WEAPONS = [
  {
    id: 'pistol',
    name: 'M9 PISTOL',
    shortName: 'PISTOL',
    description: 'Reliable sidearm with crisp accuracy and fast reload.',
    unlockCost: 0,
    damage: 26,
    fireRateMs: 260,
    magSize: 12,
    reserveStart: 9999, // infinite pistol backup ammo
    infiniteReserve: true,
    reloadMs: 1150,
    spreadDeg: 2.5,
    pellets: 1,
    projectileSpeed: 980,
    range: 760,
    autoFire: false,
    muzzleColor: 0xffd43b,
    sound: 'pistol',
    texture: 'weapon_pistol',
    tracerLen: 18
  },
  {
    id: 'shotgun',
    name: 'M870 SHOTGUN',
    shortName: 'SHOTGUN',
    description: 'Devastating 6-pellet close-range spread.',
    unlockCost: 220,
    damage: 20, // per pellet (120 total point-blank)
    fireRateMs: 680,
    magSize: 6,
    reserveStart: 48,
    infiniteReserve: false,
    reloadMs: 1650,
    spreadDeg: 18,
    pellets: 6,
    projectileSpeed: 840,
    range: 420,
    autoFire: false,
    muzzleColor: 0xffa94d,
    sound: 'shotgun',
    texture: 'weapon_shotgun',
    tracerLen: 14
  },
  {
    id: 'rifle',
    name: 'AK-47 RIFLE',
    shortName: 'RIFLE',
    description: 'Versatile full-auto assault rifle for dense hordes.',
    unlockCost: 420,
    damage: 32,
    fireRateMs: 135,
    magSize: 30,
    reserveStart: 150,
    infiniteReserve: false,
    reloadMs: 1500,
    spreadDeg: 4.5,
    pellets: 1,
    projectileSpeed: 1080,
    range: 860,
    autoFire: true,
    muzzleColor: 0xffd43b,
    sound: 'rifle',
    texture: 'weapon_rifle',
    tracerLen: 22
  },
  {
    id: 'sniper',
    name: 'M24 SNIPER',
    shortName: 'SNIPER',
    description: 'Piercing armor-grade rounds built to drop Tanks & Bosses.',
    unlockCost: 680,
    damage: 145,
    fireRateMs: 880,
    magSize: 5,
    reserveStart: 35,
    infiniteReserve: false,
    reloadMs: 1900,
    spreadDeg: 0.6,
    pellets: 1,
    pierce: 3,
    projectileSpeed: 1520,
    range: 1200,
    autoFire: false,
    muzzleColor: 0x74c0fc,
    sound: 'sniper',
    texture: 'weapon_sniper',
    tracerLen: 34
  },
  {
    id: 'hmg',
    name: 'M249 HMG',
    shortName: 'HMG',
    description: 'Heavy belt-fed suppressive firepower with huge magazine.',
    unlockCost: 980,
    damage: 30,
    fireRateMs: 92,
    magSize: 75,
    reserveStart: 225,
    infiniteReserve: false,
    reloadMs: 2450,
    spreadDeg: 7.5,
    pellets: 1,
    projectileSpeed: 1020,
    range: 820,
    autoFire: true,
    muzzleColor: 0xff922b,
    sound: 'hmg',
    texture: 'weapon_hmg',
    tracerLen: 20
  }
];

export const WEAPON_UPGRADE_STATS = [
  { id: 'damage', label: 'DAMAGE', maxLevel: 5, baseCost: 90, stepCost: 75, multPerLvl: 0.16 },
  { id: 'fireRate', label: 'FIRE RATE', maxLevel: 5, baseCost: 85, stepCost: 70, multPerLvl: 0.10 },
  { id: 'magazine', label: 'MAGAZINE', maxLevel: 5, baseCost: 80, stepCost: 65, multPerLvl: 0.18 },
  { id: 'reload', label: 'RELOAD', maxLevel: 5, baseCost: 75, stepCost: 60, multPerLvl: 0.12 },
  { id: 'accuracy', label: 'ACCURACY', maxLevel: 5, baseCost: 70, stepCost: 55, multPerLvl: 0.15 }
];

export const PLAYER_UPGRADES = [
  { id: 'maxHealth', label: 'ARMOR (+20 HP)', maxLevel: 5, baseCost: 110, stepCost: 85, bonus: 20 },
  { id: 'moveSpeed', label: 'BOOTS (+8% SPD)', maxLevel: 5, baseCost: 95, stepCost: 75, bonus: 0.08 },
  { id: 'ammoBonus', label: 'POUCH (+25% AMMO)', maxLevel: 5, baseCost: 90, stepCost: 70, bonus: 0.25 }
];

// 5 distinct zombie enemy types
export const ZOMBIE_TYPES = {
  walker: {
    id: 'walker',
    name: 'Walker',
    hp: 65,
    speed: 98,
    damage: 11,
    attackRange: 44,
    attackCooldownMs: 950,
    radius: 20,
    rewardCoins: 10,
    scoreValue: 25,
    texture: 'zombie_walker',
    scale: 1.0,
    tint: 0xffffff
  },
  runner: {
    id: 'runner',
    name: 'Runner',
    hp: 42,
    speed: 178,
    damage: 9,
    attackRange: 40,
    attackCooldownMs: 680,
    radius: 17,
    rewardCoins: 14,
    scoreValue: 38,
    texture: 'zombie_runner',
    scale: 0.94,
    tint: 0xffffff
  },
  tank: {
    id: 'tank',
    name: 'Tank',
    hp: 240,
    speed: 72,
    damage: 24,
    attackRange: 54,
    attackCooldownMs: 1350,
    radius: 28,
    rewardCoins: 28,
    scoreValue: 85,
    texture: 'zombie_tank',
    scale: 1.24,
    tint: 0xffffff
  },
  toxic: {
    id: 'toxic',
    name: 'Toxic Spitter',
    hp: 88,
    speed: 88,
    damage: 14,
    ranged: true,
    attackRange: 340,
    attackCooldownMs: 2250,
    radius: 20,
    rewardCoins: 22,
    scoreValue: 65,
    texture: 'zombie_toxic',
    scale: 1.02,
    tint: 0xffffff
  },
  elite: {
    id: 'elite',
    name: 'Elite Stalker',
    hp: 165,
    speed: 134,
    damage: 18,
    attackRange: 48,
    attackCooldownMs: 820,
    radius: 23,
    rewardCoins: 36,
    scoreValue: 110,
    texture: 'zombie_elite',
    scale: 1.1,
    tint: 0xffffff
  }
};

// 3 distinct boss encounters
export const BOSS_TYPES = {
  butcher: {
    id: 'butcher',
    name: 'IRON BUTCHER',
    subtitle: 'CITY ABOMINATION',
    hp: 1050,
    speed: 96,
    damage: 26,
    radius: 42,
    attackCooldownMs: 2500,
    pattern: 'charge', // lunging charge + slam shockwave
    rewardCoins: 180,
    scoreValue: 550,
    texture: 'boss_butcher',
    colorHex: '#ff5252'
  },
  plague: {
    id: 'plague',
    name: 'PLAGUE LORD',
    subtitle: 'FOREST SPORE TITAN',
    hp: 1450,
    speed: 86,
    damage: 22,
    radius: 44,
    attackCooldownMs: 2200,
    pattern: 'spit_ring', // radial toxic volleys + spore pool
    rewardCoins: 260,
    scoreValue: 800,
    texture: 'boss_plague',
    colorHex: '#94d82d'
  },
  juggernaut: {
    id: 'juggernaut',
    name: 'OMEGA SUBJECT-09',
    subtitle: 'MILITARY JUGGERNAUT',
    hp: 2100,
    speed: 106,
    damage: 32,
    radius: 48,
    attackCooldownMs: 2100,
    pattern: 'hybrid', // burst projectiles + charge + summons walkers
    rewardCoins: 400,
    scoreValue: 1200,
    texture: 'boss_juggernaut',
    colorHex: '#ffb347'
  }
};

export const MAPS = [
  {
    id: 'city',
    name: 'ABANDONED CITY',
    subtitle: 'Outbreak Ground Zero',
    description: 'Shattered asphalt, wrecked sedans, concrete roadblocks, and flickering streetlamps.',
    groundTexture: 'ground_city',
    fogColor: 0x0b0e14,
    fogAlpha: 0.22,
    accentHex: '#ff8a4c',
    accentColor: 0xf08c00,
    bossId: 'butcher',
    difficultyMult: 1.0
  },
  {
    id: 'forest',
    name: 'DARK FOREST',
    subtitle: 'Deadwood Fog Zone',
    description: 'Dense pine timber, moss boulders, creeping mist, and ambush-heavy sightlines.',
    groundTexture: 'ground_forest',
    fogColor: 0x09120c,
    fogAlpha: 0.36,
    accentHex: '#94d82d',
    accentColor: 0x74b816,
    bossId: 'plague',
    difficultyMult: 1.18
  },
  {
    id: 'military',
    name: 'MILITARY OUTPOST',
    subtitle: 'Sector 09 Containment',
    description: 'Reinforced concrete bunkers, steel containers, sandbag lines, and elite infected.',
    groundTexture: 'ground_military',
    fogColor: 0x101318,
    fogAlpha: 0.26,
    accentHex: '#74c0fc',
    accentColor: 0x4dabf7,
    bossId: 'juggernaut',
    difficultyMult: 1.38
  }
];

export const CAMPAIGN_MISSIONS = [
  {
    id: 'm1',
    index: 1,
    title: 'FALL OF DOWNTOWN',
    mapId: 'city',
    wavesToClear: 3,
    bossWave: false,
    rewardCoins: 180,
    briefing: 'Hold the ruined intersection through 3 infected waves.'
  },
  {
    id: 'm2',
    index: 2,
    title: 'BUTCHER OF 5TH ST',
    mapId: 'city',
    wavesToClear: 3,
    bossWave: true,
    bossId: 'butcher',
    rewardCoins: 300,
    briefing: 'Eliminate the Iron Butcher roaming the city blockade.'
  },
  {
    id: 'm3',
    index: 3,
    title: 'MIST & SHADOWS',
    mapId: 'forest',
    wavesToClear: 4,
    bossWave: false,
    rewardCoins: 340,
    briefing: 'Push through the fog-choked pines and survive 4 waves.'
  },
  {
    id: 'm4',
    index: 4,
    title: 'ROT IN THE PINES',
    mapId: 'forest',
    wavesToClear: 3,
    bossWave: true,
    bossId: 'plague',
    rewardCoins: 460,
    briefing: 'Destroy the Plague Lord before its spores overrun the camp.'
  },
  {
    id: 'm5',
    index: 5,
    title: 'SECTOR 09 BREACH',
    mapId: 'military',
    wavesToClear: 4,
    bossWave: false,
    rewardCoins: 500,
    briefing: 'Defend the abandoned outpost perimeter from elite hordes.'
  },
  {
    id: 'm6',
    index: 6,
    title: 'FINAL CONTAINMENT',
    mapId: 'military',
    wavesToClear: 4,
    bossWave: true,
    bossId: 'juggernaut',
    rewardCoins: 750,
    briefing: 'Defeat Omega Subject-09 and reclaim Sector 09.'
  }
];

export const PICKUPS = {
  health: { id: 'health', label: '+HEALTH', color: 0x40c057, texture: 'pickup_health', healAmount: 35 },
  ammo: { id: 'ammo', label: '+AMMO', color: 0xfcc419, texture: 'pickup_ammo' },
  damage: { id: 'damage', label: '2X DMG', color: 0xff5252, texture: 'pickup_damage', durationMs: 10000 },
  speed: { id: 'speed', label: 'HASTE', color: 0x4dabf7, texture: 'pickup_speed', durationMs: 9000 },
  shield: { id: 'shield', label: 'SHIELD', color: 0x74c0fc, texture: 'pickup_shield', durationMs: 11000 },
  coin: { id: 'coin', label: '+COINS', color: 0xffd43b, texture: 'pickup_coin', value: 25 }
};

export const ACHIEVEMENTS = [
  { id: 'first_blood', title: 'FIRST BLOOD', description: 'Eliminate your first zombie.', icon: 'icon_skull', color: '#ff5252', stat: 'totalKills', target: 1 },
  { id: 'zombie_hunter', title: 'ZOMBIE HUNTER', description: 'Eliminate 50 zombies total.', icon: 'icon_skull', color: '#ffb347', stat: 'totalKills', target: 50 },
  { id: 'horde_slayer', title: 'HORDE SLAYER', description: 'Eliminate 250 zombies total.', icon: 'icon_skull', color: '#ff4d4d', stat: 'totalKills', target: 250 },
  { id: 'wave_survivor', title: 'WAVE SURVIVOR', description: 'Survive 3 waves in a single run.', icon: 'icon_wave', color: '#74c0fc', stat: 'bestWave', target: 3 },
  { id: 'survival_expert', title: 'SURVIVAL EXPERT', description: 'Survive 8 waves in a single run.', icon: 'icon_wave', color: '#69db7c', stat: 'bestWave', target: 8 },
  { id: 'boss_destroyer', title: 'BOSS DESTROYER', description: 'Defeat your first boss.', icon: 'icon_boss', color: '#ff5252', stat: 'totalBossesKilled', target: 1 },
  { id: 'weapon_collector', title: 'WEAPON COLLECTOR', description: 'Unlock 3 different weapons.', icon: 'icon_gun', color: '#ffd43b', stat: 'unlockedWeaponsCount', target: 3 },
  { id: 'arsenal_master', title: 'ARSENAL MASTER', description: 'Unlock all 5 weapons.', icon: 'icon_gun', color: '#ffb347', stat: 'unlockedWeaponsCount', target: 5 },
  { id: 'coin_collector', title: 'SCAVENGER', description: 'Earn 1,000 total coins.', icon: 'pickup_coin', color: '#ffd43b', stat: 'totalCoinsEarned', target: 1000 },
  { id: 'last_survivor', title: 'LAST SURVIVOR', description: 'Complete 3 campaign missions.', icon: 'icon_trophy', color: '#69db7c', stat: 'completedMissionsCount', target: 3 },
  { id: 'endurance_3m', title: 'UNBREAKABLE', description: 'Survive 180 seconds in one run.', icon: 'icon_trophy', color: '#94d82d', stat: 'bestSurvivalSec', target: 180 }
];

export const DEFAULT_SAVE = {
  version: 1,
  coins: 120,
  totalCoinsEarned: 120,
  totalKills: 0,
  totalWavesSurvived: 0,
  totalBossesKilled: 0,
  totalRuns: 0,
  bestWave: 0,
  bestSurvivalSec: 0,
  bestScore: 0,
  selectedWeapon: 'pistol',
  unlockedWeapons: ['pistol'],
  weaponUpgrades: {
    pistol: { damage: 0, fireRate: 0, magazine: 0, reload: 0, accuracy: 0 },
    shotgun: { damage: 0, fireRate: 0, magazine: 0, reload: 0, accuracy: 0 },
    rifle: { damage: 0, fireRate: 0, magazine: 0, reload: 0, accuracy: 0 },
    sniper: { damage: 0, fireRate: 0, magazine: 0, reload: 0, accuracy: 0 },
    hmg: { damage: 0, fireRate: 0, magazine: 0, reload: 0, accuracy: 0 }
  },
  playerUpgrades: {
    maxHealth: 0,
    moveSpeed: 0,
    ammoBonus: 0
  },
  selectedMap: 'city',
  completedMissions: [],
  achievements: [],
  settings: {
    musicEnabled: true,
    sfxEnabled: true,
    musicVolume: 0.45,
    sfxVolume: 0.72,
    shootingMode: 'manual', // 'manual' | 'auto'
    aimSensitivity: 1.0,
    reducedEffects: false
  }
};
