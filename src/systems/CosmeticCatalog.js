// Pure cosmetic-only catalog for survivor customization.
// ZERO gameplay stat modifications: items only alter visual appearance.

export const COSMETIC_CATEGORIES = ['characters', 'outfits', 'headgear', 'accessories'];

export const CATEGORY_META = {
  characters: { label: 'CHARACTERS', shortLabel: 'CHAR' },
  outfits: { label: 'OUTFITS', shortLabel: 'OUTFIT' },
  headgear: { label: 'HEADGEAR', shortLabel: 'HEAD' },
  accessories: { label: 'ACCESSORIES', shortLabel: 'GEAR' }
};

export const COSMETIC_CATALOG = {
  characters: [
    {
      id: 'default',
      category: 'characters',
      name: 'FIELD SURVIVOR',
      description: 'Standard outbreak survivor loadout. Reliable and battle-worn.',
      cost: 0,
      unlock: { type: 'default' },
      baseTint: 0xffffff,
      previewColor: 0x5d6a4c,
      accentColor: 0x7c8b68,
      style: 'default'
    },
    {
      id: 'soldier',
      category: 'characters',
      name: 'TACTICAL SOLDIER',
      description: 'Steel-blue containment unit operative trained for urban breaches.',
      cost: 180,
      unlock: { type: 'coins', cost: 180 },
      baseTint: 0xb8cbe0,
      previewColor: 0x56728f,
      accentColor: 0x4dabf7,
      style: 'soldier'
    },
    {
      id: 'scout',
      category: 'characters',
      name: 'DESERT SCOUT',
      description: 'Sun-bleached recon specialist suited for dry wasteland patrols.',
      cost: 260,
      unlock: { type: 'coins', cost: 260 },
      baseTint: 0xe2cda0,
      previewColor: 0xa68b5b,
      accentColor: 0xf08c00,
      style: 'scout'
    },
    {
      id: 'operative',
      category: 'characters',
      name: 'NIGHT OPERATIVE',
      description: 'Shadow-sector veteran. Unlock via Zombie Hunter or coins.',
      cost: 420,
      unlock: { type: 'achievement_or_coins', achievementId: 'zombie_hunter', cost: 420 },
      baseTint: 0x8c96a8,
      previewColor: 0x2c3240,
      accentColor: 0xff4d4d,
      style: 'operative'
    }
  ],

  outfits: [
    {
      id: 'standard_olive',
      category: 'outfits',
      name: 'STANDARD OLIVE',
      description: 'Issued olive-drab field jacket with worn webbing straps.',
      cost: 0,
      unlock: { type: 'default' },
      previewColor: 0x4c5942,
      accentColor: 0x7c8b68,
      style: 'standard_olive'
    },
    {
      id: 'urban_slate',
      category: 'outfits',
      name: 'URBAN SLATE',
      description: 'Muted charcoal riot vest trimmed with cold city-blue piping.',
      cost: 120,
      unlock: { type: 'coins', cost: 120 },
      previewColor: 0x495462,
      accentColor: 0x74c0fc,
      style: 'urban_slate'
    },
    {
      id: 'desert_camo',
      category: 'outfits',
      name: 'DESERT TAN',
      description: 'Arid ochre tactical rig patterned for ruined highway skirmishes.',
      cost: 160,
      unlock: { type: 'coins', cost: 160 },
      previewColor: 0x9e8458,
      accentColor: 0xe9c46a,
      style: 'desert_camo'
    },
    {
      id: 'hazard_suit',
      category: 'outfits',
      name: 'HAZARD AMBER',
      description: 'High-visibility amber containment harness with caution stripes.',
      cost: 220,
      unlock: { type: 'coins', cost: 220 },
      previewColor: 0xc97a10,
      accentColor: 0xffd43b,
      style: 'hazard_suit'
    },
    {
      id: 'hunter_crimson',
      category: 'outfits',
      name: 'ZOMBIE HUNTER',
      description: 'Dark armored mantle scarred with blood-red hunter markings.',
      cost: 300,
      unlock: { type: 'coins', cost: 300 },
      previewColor: 0x7a1c22,
      accentColor: 0xff4d4d,
      style: 'hunter_crimson'
    },
    {
      id: 'spec_ops',
      category: 'outfits',
      name: 'SPEC-OPS BLACK',
      description: 'Matte stealth carapace. Unlock via Wave Survivor or coins.',
      cost: 380,
      unlock: { type: 'achievement_or_coins', achievementId: 'wave_survivor', cost: 380 },
      previewColor: 0x1d2129,
      accentColor: 0x69db7c,
      style: 'spec_ops'
    }
  ],

  headgear: [
    {
      id: 'default_helmet',
      category: 'headgear',
      name: 'COMBAT HELMET',
      description: 'Standard dark steel ballistic helmet with dual optical studs.',
      cost: 0,
      unlock: { type: 'default' },
      previewColor: 0x3b4449,
      accentColor: 0x6bf0b8,
      style: 'default_helmet'
    },
    {
      id: 'tactical_cap',
      category: 'headgear',
      name: 'RECON CAP',
      description: 'Lightweight brimmed patrol cap built for fast street sweeps.',
      cost: 90,
      unlock: { type: 'coins', cost: 90 },
      previewColor: 0x3e4738,
      accentColor: 0xa3cf62,
      style: 'tactical_cap'
    },
    {
      id: 'hazmat_mask',
      category: 'headgear',
      name: 'RESPIRATOR',
      description: 'Sealed dual-filter gas mask built for toxic spore clouds.',
      cost: 180,
      unlock: { type: 'coins', cost: 180 },
      previewColor: 0x2b3036,
      accentColor: 0x94d82d,
      style: 'hazmat_mask'
    },
    {
      id: 'nvg_visor',
      category: 'headgear',
      name: 'NVG VISOR',
      description: 'Tri-lens glowing night-vision array over a tactical shell.',
      cost: 260,
      unlock: { type: 'coins', cost: 260 },
      previewColor: 0x1b2228,
      accentColor: 0x38d9a9,
      style: 'nvg_visor'
    },
    {
      id: 'elite_beret',
      category: 'headgear',
      name: 'VANGUARD BERET',
      description: 'Crimson officer beret. Unlock via Boss Destroyer or coins.',
      cost: 340,
      unlock: { type: 'achievement_or_coins', achievementId: 'boss_destroyer', cost: 340 },
      previewColor: 0x8f1d24,
      accentColor: 0xffd43b,
      style: 'elite_beret'
    }
  ],

  accessories: [
    {
      id: 'none',
      category: 'accessories',
      name: 'STANDARD PACK',
      description: 'Classic olive rucksack with rolled canvas bedroll.',
      cost: 0,
      unlock: { type: 'default' },
      previewColor: 0x484539,
      accentColor: 0x7c8b68,
      style: 'none'
    },
    {
      id: 'med_pack',
      category: 'accessories',
      name: 'FIELD MEDPACK',
      description: 'High-contrast trauma kit strapped cleanly across the pack.',
      cost: 110,
      unlock: { type: 'coins', cost: 110 },
      previewColor: 0xdce0e5,
      accentColor: 0xe03131,
      style: 'med_pack'
    },
    {
      id: 'radio_pack',
      category: 'accessories',
      name: 'COMMS RIG',
      description: 'Military field radio with whip antenna and amber signal LED.',
      cost: 190,
      unlock: { type: 'coins', cost: 190 },
      previewColor: 0x3b424c,
      accentColor: 0xf08c00,
      style: 'radio_pack'
    },
    {
      id: 'hazard_tank',
      category: 'accessories',
      name: 'BIO-CANISTER',
      description: 'Twin pressurized containment cylinders glowing toxic green.',
      cost: 280,
      unlock: { type: 'coins', cost: 280 },
      previewColor: 0x2f3b32,
      accentColor: 0x94d82d,
      style: 'hazard_tank'
    }
  ]
};

export function getCategoryItems(category) {
  const list = COSMETIC_CATALOG[category];
  return Array.isArray(list) ? list : [];
}

export function getCosmeticItem(category, id) {
  if (typeof category !== 'string' || typeof id !== 'string') return null;
  const list = getCategoryItems(category);
  return list.find((item) => item.id === id) || null;
}

export function getDefaultEquipped() {
  return {
    characters: 'default',
    outfits: 'standard_olive',
    headgear: 'default_helmet',
    accessories: 'none'
  };
}

export function getDefaultOwned() {
  return {
    characters: ['default'],
    outfits: ['standard_olive'],
    headgear: ['default_helmet'],
    accessories: ['none']
  };
}

export function isAchievementUnlockMet(item, achievements = []) {
  if (!item || !item.unlock || typeof item.unlock !== 'object') return false;
  const { type, achievementId } = item.unlock;
  if (type !== 'achievement_or_coins' && type !== 'achievement') return false;
  if (typeof achievementId !== 'string' || !achievementId) return false;
  return Array.isArray(achievements) && achievements.includes(achievementId);
}
