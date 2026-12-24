// Pure cosmetic appearance spec + shared Phaser top-down layered renderer.
// Reused by BOTH gameplay Player entity AND SurvivorCustomizationScene preview.
//
// Alignment reference: public/assets/player/player_sheet.svg
// - Frame: 96x96, sprite origin (0.5, 0.5) => center at (48, 48)
// - Soldier drawn at translate(44, 48) facing +X => (-4, 0) offset from center
// - Backpack:  x -28..-14, y -13..13 (bedroll extends to x -31)
// - Shoulders: x -16..8,   y -20..20
// - Helmet:    center (-3, 0), r = 11.2
// - Visor/NVG: x 5.5..8.7, y -4..4

import { getCosmeticItem, getDefaultEquipped } from './CosmeticCatalog.js';

const CHARACTER_VISUAL_SPECS = {
  default: {
    style: 'default',
    label: 'FIELD SURVIVOR',
    primaryColor: 0x5d6a4c,
    secondaryColor: 0x3b4432,
    accentColor: 0x7c8b68,
    trimColor: 0xa3cf62,
    outlineColor: 0x151a12,
    glowColor: 0xa3cf62
  },
  soldier: {
    style: 'soldier',
    label: 'TACTICAL SOLDIER',
    primaryColor: 0x456380,
    secondaryColor: 0x253546,
    accentColor: 0x4dabf7,
    trimColor: 0x74c0fc,
    outlineColor: 0x0e161f,
    glowColor: 0x74c0fc
  },
  scout: {
    style: 'scout',
    label: 'DESERT SCOUT',
    primaryColor: 0xb6955e,
    secondaryColor: 0x7c6138,
    accentColor: 0xf08c00,
    trimColor: 0xffc078,
    outlineColor: 0x241a0d,
    glowColor: 0xffb347
  },
  operative: {
    style: 'operative',
    label: 'NIGHT OPERATIVE',
    primaryColor: 0x1f2430,
    secondaryColor: 0x11141c,
    accentColor: 0xff4d4d,
    trimColor: 0xff6b6b,
    outlineColor: 0x07090d,
    glowColor: 0xff4d4d
  }
};

const OUTFIT_SPECS = {
  standard_olive: {
    style: 'standard_olive',
    hasOverlay: false,
    shoulderColor: 0x4c5942,
    vestColor: 0x252923,
    trimColor: 0x7c8b68,
    stripeColor: 0x5d6a4c,
    outlineColor: 0x121610
  },
  urban_slate: {
    style: 'urban_slate',
    hasOverlay: true,
    shoulderColor: 0x434d5b,
    vestColor: 0x252b34,
    trimColor: 0x74c0fc,
    stripeColor: 0x6c7a8d,
    outlineColor: 0x11151b
  },
  desert_camo: {
    style: 'desert_camo',
    hasOverlay: true,
    shoulderColor: 0x9c8256,
    vestColor: 0x5e4d32,
    trimColor: 0xe9c46a,
    stripeColor: 0xc2aa7c,
    outlineColor: 0x211a10
  },
  hazard_suit: {
    style: 'hazard_suit',
    hasOverlay: true,
    shoulderColor: 0xc97a10,
    vestColor: 0x2b2419,
    trimColor: 0xffd43b,
    stripeColor: 0x191b1e,
    outlineColor: 0x1c1408
  },
  hunter_crimson: {
    style: 'hunter_crimson',
    hasOverlay: true,
    shoulderColor: 0x6e181e,
    vestColor: 0x231416,
    trimColor: 0xff4d4d,
    stripeColor: 0xa61e2a,
    outlineColor: 0x14080a
  },
  spec_ops: {
    style: 'spec_ops',
    hasOverlay: true,
    shoulderColor: 0x1e232c,
    vestColor: 0x12151b,
    trimColor: 0x69db7c,
    stripeColor: 0x3b4454,
    outlineColor: 0x090b0f
  }
};

const HEADGEAR_SPECS = {
  default_helmet: {
    style: 'default_helmet',
    hasOverlay: false,
    primaryColor: 0x3b4449,
    secondaryColor: 0x1d2226,
    accentColor: 0x6bf0b8,
    glowColor: 0x6bf0b8,
    outlineColor: 0x0f1214
  },
  tactical_cap: {
    style: 'tactical_cap',
    hasOverlay: true,
    primaryColor: 0x454f3c,
    secondaryColor: 0x2b3326,
    accentColor: 0xa3cf62,
    glowColor: 0xa3cf62,
    outlineColor: 0x10140d
  },
  hazmat_mask: {
    style: 'hazmat_mask',
    hasOverlay: true,
    primaryColor: 0x2c3238,
    secondaryColor: 0x181c20,
    accentColor: 0x94d82d,
    glowColor: 0x74b816,
    outlineColor: 0x0b0d0f
  },
  nvg_visor: {
    style: 'nvg_visor',
    hasOverlay: true,
    primaryColor: 0x1d242c,
    secondaryColor: 0x11161c,
    accentColor: 0x38d9a9,
    glowColor: 0x63e6be,
    outlineColor: 0x090c10
  },
  elite_beret: {
    style: 'elite_beret',
    hasOverlay: true,
    primaryColor: 0x8f1d24,
    secondaryColor: 0x5c1116,
    accentColor: 0xffd43b,
    glowColor: 0xffd43b,
    outlineColor: 0x210608
  }
};

const ACCESSORY_SPECS = {
  none: {
    style: 'none',
    hasOverlay: false,
    primaryColor: 0x484539,
    secondaryColor: 0x252822,
    accentColor: 0x7c8b68,
    glowColor: 0x7c8b68,
    outlineColor: 0x121512
  },
  med_pack: {
    style: 'med_pack',
    hasOverlay: true,
    primaryColor: 0xdce0e5,
    secondaryColor: 0xadb5bd,
    accentColor: 0xe03131,
    glowColor: 0xff6b6b,
    outlineColor: 0x1c1f24
  },
  radio_pack: {
    style: 'radio_pack',
    hasOverlay: true,
    primaryColor: 0x363d47,
    secondaryColor: 0x1f242b,
    accentColor: 0xf08c00,
    glowColor: 0xffc078,
    outlineColor: 0x0e1116
  },
  hazard_tank: {
    style: 'hazard_tank',
    hasOverlay: true,
    primaryColor: 0x2e3932,
    secondaryColor: 0x495057,
    accentColor: 0x94d82d,
    glowColor: 0xc0eb75,
    outlineColor: 0x101712
  }
};

function sanitizeAppearance(appearance) {
  const defaults = getDefaultEquipped();
  const src =
    appearance && typeof appearance === 'object' && !Array.isArray(appearance) ? appearance : {};

  const pick = (category) => {
    const id = src[category];
    return getCosmeticItem(category, id) ? id : defaults[category];
  };

  return {
    characters: pick('characters'),
    outfits: pick('outfits'),
    headgear: pick('headgear'),
    accessories: pick('accessories')
  };
}

export function getAppearanceRenderSpec(appearance) {
  const equipped = sanitizeAppearance(appearance);
  const charItem = getCosmeticItem('characters', equipped.characters);

  return {
    equipped,
    characterId: equipped.characters,
    outfitId: equipped.outfits,
    headgearId: equipped.headgear,
    accessoryId: equipped.accessories,
    baseTint: typeof charItem?.baseTint === 'number' ? charItem.baseTint : 0xffffff,
    characterAccent: typeof charItem?.accentColor === 'number' ? charItem.accentColor : 0x7c8b68,
    characterVisual: {
      ...(CHARACTER_VISUAL_SPECS[equipped.characters] || CHARACTER_VISUAL_SPECS.default)
    },
    outfit: { ...(OUTFIT_SPECS[equipped.outfits] || OUTFIT_SPECS.standard_olive) },
    headgear: { ...(HEADGEAR_SPECS[equipped.headgear] || HEADGEAR_SPECS.default_helmet) },
    accessory: { ...(ACCESSORY_SPECS[equipped.accessories] || ACCESSORY_SPECS.none) }
  };
}

function appearanceCacheKey(spec, scale) {
  const { characters, outfits, headgear, accessories } = spec.equipped;
  return `${characters}|${outfits}|${headgear}|${accessories}|${Number(scale).toFixed(4)}`;
}

/**
 * Draws distinctive base character back silhouette (field pack / armor cradle /
 * desert poncho scarf tail / stealth cloak fins) BEFORE accessory overlays.
 */
function _drawCharacterBackBase(gfx, cv, s) {
  if (cv.style === 'soldier') {
    // Wide armored containment pack frame peeking beyond shoulders
    gfx.fillStyle(cv.secondaryColor, 0.96);
    gfx.fillRoundedRect(-29.5 * s, -15 * s, 15.5 * s, 30 * s, 3.2 * s);
    gfx.lineStyle(Math.max(1, 1.5 * s), cv.outlineColor, 0.95);
    gfx.strokeRoundedRect(-29.5 * s, -15 * s, 15.5 * s, 30 * s, 3.2 * s);

    // Side ballistic pack bumpers
    gfx.fillStyle(cv.primaryColor, 0.94);
    gfx.fillRect(-27.2 * s, -16.8 * s, 9.2 * s, 3.2 * s);
    gfx.fillRect(-27.2 * s, 13.6 * s, 9.2 * s, 3.2 * s);

    // Cyan tactical charge strip across rear pack
    gfx.fillStyle(cv.trimColor, 0.85);
    gfx.fillRect(-28.4 * s, -7.2 * s, 2.2 * s, 14.4 * s);
    return;
  }

  if (cv.style === 'scout') {
    // Asymmetric flowing tan desert recon scarf tail streaming behind pack
    gfx.fillStyle(cv.secondaryColor, 0.92);
    gfx.fillTriangle(-19 * s, -4 * s, -40 * s, -13 * s, -34 * s, -1 * s);
    gfx.lineStyle(Math.max(0.9, 1.2 * s), cv.outlineColor, 0.85);
    gfx.strokeTriangle(-19 * s, -4 * s, -40 * s, -13 * s, -34 * s, -1 * s);

    // Main flowing desert scarf / mantle fold
    gfx.fillStyle(cv.primaryColor, 0.96);
    gfx.fillTriangle(-16 * s, -11 * s, -38 * s, -4 * s, -22 * s, 11 * s);
    gfx.lineStyle(Math.max(0.9, 1.3 * s), cv.outlineColor, 0.9);
    gfx.strokeTriangle(-16 * s, -11 * s, -38 * s, -4 * s, -22 * s, 11 * s);

    // Secondary trailing ribbon tip
    gfx.fillStyle(cv.primaryColor, 0.88);
    gfx.fillTriangle(-24 * s, 4 * s, -36 * s, 12 * s, -28 * s, 1 * s);

    // Subtle amber recon trim stripe across scarf
    gfx.lineStyle(Math.max(1, 1.8 * s), cv.accentColor, 0.92);
    gfx.lineBetween(-21 * s, -6.5 * s, -32.5 * s, -2.5 * s);
    return;
  }

  if (cv.style === 'operative') {
    // Swept dark stealth cloak tail fins behind shoulders & pack
    gfx.fillStyle(cv.secondaryColor, 0.97);
    gfx.fillTriangle(-15 * s, -18 * s, -35 * s, -11 * s, -22 * s, 0);
    gfx.fillTriangle(-15 * s, 18 * s, -35 * s, 11 * s, -22 * s, 0);
    gfx.lineStyle(Math.max(0.9, 1.3 * s), cv.outlineColor, 0.96);
    gfx.strokeTriangle(-15 * s, -18 * s, -35 * s, -11 * s, -22 * s, 0);
    gfx.strokeTriangle(-15 * s, 18 * s, -35 * s, 11 * s, -22 * s, 0);

    // Angular rear cloak spine plate
    gfx.fillStyle(cv.primaryColor, 0.96);
    gfx.fillTriangle(-14 * s, -13 * s, -31 * s, 0, -14 * s, 13 * s);
    gfx.lineStyle(Math.max(0.9, 1.2 * s), cv.outlineColor, 0.94);
    gfx.strokeTriangle(-14 * s, -13 * s, -31 * s, 0, -14 * s, 13 * s);

    // Crisp crimson edge sensors along swept cloak fins
    gfx.lineStyle(Math.max(1, 1.6 * s), cv.accentColor, 0.92);
    gfx.lineBetween(-18 * s, -16.2 * s, -32 * s, -10.4 * s);
    gfx.lineBetween(-18 * s, 16.2 * s, -32 * s, 10.4 * s);
    return;
  }

  // Default: classic olive field pack with practical bedroll straps
  gfx.fillStyle(cv.secondaryColor, 0.9);
  gfx.fillRoundedRect(-28.5 * s, -12.5 * s, 13.5 * s, 25 * s, 3 * s);
  gfx.lineStyle(Math.max(0.9, 1.2 * s), cv.outlineColor, 0.88);
  gfx.strokeRoundedRect(-28.5 * s, -12.5 * s, 13.5 * s, 25 * s, 3 * s);

  gfx.fillStyle(cv.accentColor, 0.82);
  gfx.fillRect(-26.8 * s, -8.5 * s, 10.5 * s, 2.2 * s);
  gfx.fillRect(-26.8 * s, 6.3 * s, 10.5 * s, 2.2 * s);
}

/**
 * Draws distinctive base character top silhouette (pauldrons / recon poncho /
 * stealth blades & visor trim) BEFORE optional outfit & headgear overlays.
 */
function _drawCharacterTopBase(gfx, cv, s) {
  if (cv.style === 'soldier') {
    // Wide steel-blue ballistic shoulder pauldrons
    for (const dir of [-1, 1]) {
      const py = dir < 0 ? -24.5 : 11.2;
      const stripeY = dir < 0 ? -22.2 : 22.2;
      gfx.fillStyle(cv.primaryColor, 0.97);
      gfx.fillRoundedRect(-16.5 * s, py * s, 22.2 * s, 13.3 * s, 3.8 * s);
      gfx.lineStyle(Math.max(1, 1.6 * s), cv.outlineColor, 0.96);
      gfx.strokeRoundedRect(-16.5 * s, py * s, 22.2 * s, 13.3 * s, 3.8 * s);

      // Armor plate bevel
      gfx.fillStyle(cv.secondaryColor, 0.9);
      gfx.fillRoundedRect(-13.8 * s, (dir < 0 ? -21.5 : 14.5) * s, 16.5 * s, 7 * s, 2 * s);

      // High-contrast steel-blue trim stripe
      gfx.lineStyle(Math.max(1, 2.1 * s), cv.trimColor, 0.96);
      gfx.lineBetween(-13.2 * s, stripeY * s, 2.8 * s, stripeY * s);
    }

    // Reinforced chest/collar yoke bridging behind helmet
    gfx.fillStyle(cv.secondaryColor, 0.95);
    gfx.fillRoundedRect(-16.8 * s, -13.5 * s, 9.2 * s, 27 * s, 2.8 * s);
    gfx.lineStyle(Math.max(0.9, 1.4 * s), cv.outlineColor, 0.94);
    gfx.strokeRoundedRect(-16.8 * s, -13.5 * s, 9.2 * s, 27 * s, 2.8 * s);

    // Helmet ridge & ear-cup accents (stays subtle beneath optional headgear)
    gfx.fillStyle(cv.secondaryColor, 0.92);
    gfx.fillRoundedRect(-9.2 * s, -2.5 * s, 12.2 * s, 5 * s, 1.8 * s);
    gfx.fillStyle(cv.accentColor, 0.9);
    gfx.fillRect(-10.2 * s, -11.6 * s, 5.2 * s, 2.6 * s);
    gfx.fillRect(-10.2 * s, 9 * s, 5.2 * s, 2.6 * s);
    // Crisp visor glint
    gfx.fillStyle(cv.trimColor, 0.92);
    gfx.fillRect(6.2 * s, -4.4 * s, 2.4 * s, 8.8 * s);
    return;
  }

  if (cv.style === 'scout') {
    // Draped desert recon poncho / mantle (asymmetric organic triangular flaps)
    gfx.fillStyle(cv.primaryColor, 0.96);
    gfx.fillTriangle(-17.5 * s, -18.5 * s, 9 * s, -21.5 * s, 4 * s, -7 * s);
    gfx.fillTriangle(-17.5 * s, 18.5 * s, 7 * s, 20.5 * s, 3.5 * s, 7 * s);
    gfx.lineStyle(Math.max(0.9, 1.4 * s), cv.outlineColor, 0.92);
    gfx.strokeTriangle(-17.5 * s, -18.5 * s, 9 * s, -21.5 * s, 4 * s, -7 * s);
    gfx.strokeTriangle(-17.5 * s, 18.5 * s, 7 * s, 20.5 * s, 3.5 * s, 7 * s);

    // Wrapped shoulder scarf collar
    gfx.fillStyle(cv.secondaryColor, 0.95);
    gfx.fillRoundedRect(-16.2 * s, -15.5 * s, 11 * s, 31 * s, 5.2 * s);
    gfx.lineStyle(Math.max(0.9, 1.3 * s), cv.outlineColor, 0.92);
    gfx.strokeRoundedRect(-16.2 * s, -15.5 * s, 11 * s, 31 * s, 5.2 * s);

    // Arid tan utility pouch trim on right shoulder
    gfx.fillStyle(0xd8c398, 0.95);
    gfx.fillRoundedRect(-10.5 * s, 12.2 * s, 7.6 * s, 5.2 * s, 1.4 * s);
    gfx.lineStyle(Math.max(0.8, 1.1 * s), cv.outlineColor, 0.88);
    gfx.strokeRoundedRect(-10.5 * s, 12.2 * s, 7.6 * s, 5.2 * s, 1.4 * s);

    // Subtle amber recon stripe across poncho collar & brow goggles hint
    gfx.lineStyle(Math.max(1, 2 * s), cv.accentColor, 0.96);
    gfx.lineBetween(-13.8 * s, -13.5 * s, -13.8 * s, 13.5 * s);
    gfx.fillStyle(cv.glowColor, 0.88);
    gfx.fillRoundedRect(4.8 * s, -6.2 * s, 2.8 * s, 4.6 * s, 1.2 * s);
    gfx.fillRoundedRect(4.8 * s, 1.6 * s, 2.8 * s, 4.6 * s, 1.2 * s);
    return;
  }

  if (cv.style === 'operative') {
    // Sleek angled obsidian stealth shoulder blades extending razor-sharp
    for (const dir of [-1, 1]) {
      gfx.fillStyle(cv.primaryColor, 0.98);
      gfx.fillTriangle(
        -19.5 * s,
        dir * 24.2 * s,
        9.2 * s,
        dir * 16.5 * s,
        -13.2 * s,
        dir * 9.5 * s
      );
      gfx.lineStyle(Math.max(1, 1.5 * s), cv.outlineColor, 0.98);
      gfx.strokeTriangle(
        -19.5 * s,
        dir * 24.2 * s,
        9.2 * s,
        dir * 16.5 * s,
        -13.2 * s,
        dir * 9.5 * s
      );

      // Sharp crimson leading edge trim (reads crisply even at 0.50 zoom)
      gfx.lineStyle(Math.max(1.1, 2 * s), cv.accentColor, 0.98);
      gfx.lineBetween(-17.8 * s, dir * 22.8 * s, 7 * s, dir * 16.2 * s);
    }

    // Swept dark cowl collar behind helmet
    gfx.fillStyle(cv.secondaryColor, 0.98);
    gfx.fillTriangle(-17.5 * s, -14.5 * s, -6.5 * s, -11.5 * s, -14 * s, 0);
    gfx.fillTriangle(-17.5 * s, 14.5 * s, -6.5 * s, 11.5 * s, -14 * s, 0);

    // Subtle matte hood crown + glowing crimson tactical visor slit
    gfx.fillStyle(cv.primaryColor, 0.96);
    gfx.fillCircle(-3 * s, 0, 10.6 * s);
    gfx.lineStyle(Math.max(0.9, 1.4 * s), cv.outlineColor, 0.96);
    gfx.strokeCircle(-3 * s, 0, 10.6 * s);

    // Crimson visor/sensor glow bar & shoulder pips
    gfx.fillStyle(cv.accentColor, 0.34);
    gfx.fillRoundedRect(4.2 * s, -6.8 * s, 5.2 * s, 13.6 * s, 2.2 * s);
    gfx.fillStyle(cv.glowColor, 1);
    gfx.fillRoundedRect(5.6 * s, -5.2 * s, 2.6 * s, 10.4 * s, 1.2 * s);
    gfx.fillStyle(0xffffff, 0.85);
    gfx.fillRect(6.2 * s, -3.2 * s, 1.1 * s, 6.4 * s);
    return;
  }

  // Default: practical olive field harness straps & simple shoulder tabs
  gfx.fillStyle(cv.primaryColor, 0.85);
  gfx.fillRoundedRect(-14 * s, -18.5 * s, 13.5 * s, 6.8 * s, 2.6 * s);
  gfx.fillRoundedRect(-14 * s, 11.7 * s, 13.5 * s, 6.8 * s, 2.6 * s);
  gfx.lineStyle(Math.max(0.8, 1.1 * s), cv.outlineColor, 0.8);
  gfx.strokeRoundedRect(-14 * s, -18.5 * s, 13.5 * s, 6.8 * s, 2.6 * s);
  gfx.strokeRoundedRect(-14 * s, 11.7 * s, 13.5 * s, 6.8 * s, 2.6 * s);

  gfx.fillStyle(cv.accentColor, 0.85);
  gfx.fillRect(-11.5 * s, -16.2 * s, 7.8 * s, 2 * s);
  gfx.fillRect(-11.5 * s, 14.2 * s, 7.8 * s, 2 * s);
}

/**
 * Draws top-down backpack/accessory layer aligned to player_sheet.svg backpack:
 * local frame center = (0,0), backpack box ≈ (-28..-14, -13..13).
 */
export function drawBackCosmetic(gfx, appearance, scale = 1) {
  if (!gfx) return;
  gfx.clear();

  const spec = getAppearanceRenderSpec(appearance);
  const s = typeof scale === 'number' && Number.isFinite(scale) && scale > 0 ? scale : 1;

  // Base character back silhouette always renders before optional accessory overlays
  _drawCharacterBackBase(gfx, spec.characterVisual, s);

  const acc = spec.accessory;
  if (!acc.hasOverlay) return;

  if (acc.style === 'med_pack') {
    // High-contrast trauma medkit pouch over backpack
    gfx.fillStyle(acc.primaryColor, 0.98);
    gfx.fillRoundedRect(-27.8 * s, -11.5 * s, 13.8 * s, 23 * s, 3.2 * s);
    gfx.lineStyle(Math.max(1, 1.5 * s), acc.outlineColor, 0.95);
    gfx.strokeRoundedRect(-27.8 * s, -11.5 * s, 13.8 * s, 23 * s, 3.2 * s);

    // Side retention straps
    gfx.fillStyle(acc.secondaryColor, 0.95);
    gfx.fillRect(-27.2 * s, -8.5 * s, 12.6 * s, 2.2 * s);
    gfx.fillRect(-27.2 * s, 6.3 * s, 12.6 * s, 2.2 * s);

    // Red medical cross emblem
    gfx.fillStyle(acc.accentColor, 1);
    gfx.fillRect(-22.2 * s, -4.8 * s, 2.8 * s, 9.6 * s);
    gfx.fillRect(-25.6 * s, -1.4 * s, 9.6 * s, 2.8 * s);

    // Subtle blood-red clasp dot on rear edge
    gfx.fillStyle(acc.glowColor, 0.9);
    gfx.fillCircle(-28.4 * s, 0, 1.7 * s);
    return;
  }

  if (acc.style === 'radio_pack') {
    // Tactical field comms housing
    gfx.fillStyle(acc.primaryColor, 0.98);
    gfx.fillRoundedRect(-28.2 * s, -12 * s, 14.2 * s, 24 * s, 2.8 * s);
    gfx.lineStyle(Math.max(1, 1.5 * s), acc.outlineColor, 0.95);
    gfx.strokeRoundedRect(-28.2 * s, -12 * s, 14.2 * s, 24 * s, 2.8 * s);

    // Recessed speaker/battery panel
    gfx.fillStyle(acc.secondaryColor, 0.95);
    gfx.fillRoundedRect(-25.8 * s, -9.2 * s, 9.4 * s, 9.2 * s, 1.4 * s);
    gfx.fillRoundedRect(-25.8 * s, 1.8 * s, 9.4 * s, 7.6 * s, 1.4 * s);

    // Grille vent lines
    gfx.lineStyle(Math.max(0.8, 1.1 * s), 0x626c7a, 0.85);
    gfx.lineBetween(-24.2 * s, -6.8 * s, -18 * s, -6.8 * s);
    gfx.lineBetween(-24.2 * s, -4.6 * s, -18 * s, -4.6 * s);
    gfx.lineBetween(-24.2 * s, -2.4 * s, -18 * s, -2.4 * s);

    // Amber status LED + glow
    gfx.fillStyle(acc.accentColor, 0.35);
    gfx.fillCircle(-21.2 * s, 5.4 * s, 3.2 * s);
    gfx.fillStyle(acc.glowColor, 1);
    gfx.fillCircle(-21.2 * s, 5.4 * s, 1.5 * s);

    // Whip antenna extending rearward/sideways
    gfx.fillStyle(0x16191f, 1);
    gfx.fillCircle(-26.5 * s, -10.5 * s, 2.1 * s);
    gfx.lineStyle(Math.max(1, 1.6 * s), 0xadb5bd, 0.95);
    gfx.lineBetween(-26.5 * s, -10.5 * s, -39.5 * s, -16.2 * s);
    gfx.fillStyle(acc.accentColor, 0.95);
    gfx.fillCircle(-39.5 * s, -16.2 * s, 1.4 * s);
    return;
  }

  if (acc.style === 'hazard_tank') {
    // Frame cradle behind backpack
    gfx.fillStyle(acc.primaryColor, 0.96);
    gfx.fillRoundedRect(-29.2 * s, -12.6 * s, 15.2 * s, 25.2 * s, 3 * s);
    gfx.lineStyle(Math.max(1, 1.4 * s), acc.outlineColor, 0.95);
    gfx.strokeRoundedRect(-29.2 * s, -12.6 * s, 15.2 * s, 25.2 * s, 3 * s);

    // Twin pressurized bio-canisters (left & right along Y)
    for (const cy of [-6.4, 6.4]) {
      gfx.fillStyle(acc.secondaryColor, 0.98);
      gfx.fillRoundedRect(-27.8 * s, (cy - 4.4) * s, 12.6 * s, 8.8 * s, 3.6 * s);
      gfx.lineStyle(Math.max(0.8, 1.2 * s), acc.outlineColor, 0.95);
      gfx.strokeRoundedRect(-27.8 * s, (cy - 4.4) * s, 12.6 * s, 8.8 * s, 3.6 * s);

      // Glowing toxic core window
      gfx.fillStyle(acc.accentColor, 0.88);
      gfx.fillRoundedRect(-25.4 * s, (cy - 2.4) * s, 7.8 * s, 4.8 * s, 1.8 * s);
      gfx.fillStyle(acc.glowColor, 0.85);
      gfx.fillRect(-24.2 * s, (cy - 1.5) * s, 5.4 * s, 1.5 * s);
    }

    // Central manifold bar & hose stub
    gfx.fillStyle(0x1f2529, 1);
    gfx.fillRect(-22.8 * s, -12.2 * s, 3.2 * s, 24.4 * s);
    gfx.lineStyle(Math.max(1, 1.8 * s), acc.accentColor, 0.72);
    gfx.lineBetween(-15 * s, -6.5 * s, -11.5 * s, -12 * s);
    gfx.lineBetween(-15 * s, 6.5 * s, -11.5 * s, 12 * s);
  }
}

/**
 * Draws top-down outfit shoulder/vest overlay AND headgear overlay aligned to player_sheet.svg:
 * - Shoulders: x -16..8, y -20..20
 * - Helmet center: (-3, 0), radius 11.2
 * - Visor/mask front: x 5.5..8.7, y -4..4
 */
export function drawTopCosmetic(gfx, appearance, scale = 1) {
  if (!gfx) return;
  gfx.clear();

  const spec = getAppearanceRenderSpec(appearance);
  const s = typeof scale === 'number' && Number.isFinite(scale) && scale > 0 ? scale : 1;

  // 0) Base character top silhouette (pauldrons / poncho / stealth blades)
  _drawCharacterTopBase(gfx, spec.characterVisual, s);

  // 1) Outfit overlay (shoulders, pauldrons, collar trim)
  const outfit = spec.outfit;
  if (outfit.hasOverlay) {
    // Left and right contoured shoulder armor pads (leave arms/gun & helmet clear)
    for (const dir of [-1, 1]) {
      const py = dir < 0 ? -21.2 : 10.6;
      const edgeY = dir < 0 ? -19.2 : 19.2;

      gfx.fillStyle(outfit.shoulderColor, 0.94);
      gfx.fillRoundedRect(-15.5 * s, py * s, 18.8 * s, 10.6 * s, 4.2 * s);
      gfx.lineStyle(Math.max(0.9, 1.4 * s), outfit.outlineColor, 0.92);
      gfx.strokeRoundedRect(-15.5 * s, py * s, 18.8 * s, 10.6 * s, 4.2 * s);

      // Shoulder trim piping
      gfx.lineStyle(Math.max(0.9, 1.7 * s), outfit.trimColor, 0.88);
      gfx.lineBetween(-12.5 * s, edgeY * s, 0.2 * s, edgeY * s);
    }

    // Back collar / yoke harness plate bridging behind helmet
    gfx.fillStyle(outfit.vestColor, 0.88);
    gfx.fillRoundedRect(-15.8 * s, -12.5 * s, 7.6 * s, 25 * s, 2.5 * s);
    gfx.lineStyle(Math.max(0.8, 1.1 * s), outfit.outlineColor, 0.9);
    gfx.strokeRoundedRect(-15.8 * s, -12.5 * s, 7.6 * s, 25 * s, 2.5 * s);

    // Style-specific tactical accents
    if (outfit.style === 'desert_camo') {
      gfx.fillStyle(outfit.stripeColor, 0.72);
      gfx.fillRoundedRect(-12 * s, -18 * s, 6.2 * s, 3.8 * s, 1.2 * s);
      gfx.fillRoundedRect(-5 * s, 13.8 * s, 5.8 * s, 4.2 * s, 1.2 * s);
      gfx.fillRoundedRect(-13.8 * s, -4.5 * s, 4.2 * s, 8.2 * s, 1.2 * s);
    } else if (outfit.style === 'hazard_suit') {
      // Bold amber/black caution stripes on both shoulders
      gfx.fillStyle(outfit.stripeColor, 0.9);
      for (const sx of [-11.5, -5.5]) {
        gfx.fillRect(sx * s, -20.2 * s, 2.6 * s, 8.2 * s);
        gfx.fillRect(sx * s, 12 * s, 2.6 * s, 8.2 * s);
      }
      gfx.fillStyle(outfit.trimColor, 0.95);
      gfx.fillRect(-13.6 * s, -9.5 * s, 2.2 * s, 19 * s);
    } else if (outfit.style === 'hunter_crimson') {
      // Crimson mantle slashes + blood-red collar accent
      gfx.fillStyle(outfit.stripeColor, 0.92);
      gfx.fillTriangle(-14 * s, -17 * s, -4 * s, -20 * s, -8 * s, -12 * s);
      gfx.fillTriangle(-14 * s, 17 * s, -4 * s, 20 * s, -8 * s, 12 * s);
      gfx.fillStyle(outfit.trimColor, 0.9);
      gfx.fillRect(-14.2 * s, -5 * s, 2.4 * s, 10 * s);
    } else if (outfit.style === 'spec_ops') {
      // Subtle slate armor bevels + green stealth sensor pips
      gfx.fillStyle(outfit.stripeColor, 0.85);
      gfx.fillRoundedRect(-12.8 * s, -18.2 * s, 12.2 * s, 3.2 * s, 1.2 * s);
      gfx.fillRoundedRect(-12.8 * s, 15 * s, 12.2 * s, 3.2 * s, 1.2 * s);
      gfx.fillStyle(outfit.trimColor, 0.95);
      gfx.fillCircle(-12 * s, -12.6 * s, 1.4 * s);
      gfx.fillCircle(-12 * s, 12.6 * s, 1.4 * s);
    } else if (outfit.style === 'urban_slate') {
      // Crisp slate armor ribs + cool cyan shoulder patch
      gfx.fillStyle(outfit.stripeColor, 0.8);
      gfx.fillRect(-10.5 * s, -17.5 * s, 9.2 * s, 2.4 * s);
      gfx.fillRect(-10.5 * s, 15.1 * s, 9.2 * s, 2.4 * s);
      gfx.fillStyle(outfit.trimColor, 0.9);
      gfx.fillRect(-7.5 * s, -19.2 * s, 3.8 * s, 2.2 * s);
      gfx.fillRect(-7.5 * s, 17 * s, 3.8 * s, 2.2 * s);
    }
  }

  // 2) Headgear overlay (centered on helmet at (-3, 0), radius 11.2)
  const head = spec.headgear;
  if (!head.hasOverlay) return;

  const hx = -3;
  const hy = 0;

  if (head.style === 'tactical_cap') {
    // Low-profile cap crown covering helmet top
    gfx.fillStyle(head.primaryColor, 0.98);
    gfx.fillCircle(hx * s, hy * s, 10.6 * s);
    gfx.lineStyle(Math.max(1, 1.5 * s), head.outlineColor, 0.95);
    gfx.strokeCircle(hx * s, hy * s, 10.6 * s);

    // Forward curved visor brim (+X)
    gfx.fillStyle(head.secondaryColor, 0.98);
    gfx.fillRoundedRect(3.2 * s, -8.2 * s, 9.4 * s, 16.4 * s, 5.2 * s);
    gfx.lineStyle(Math.max(0.9, 1.2 * s), head.outlineColor, 0.95);
    gfx.strokeRoundedRect(3.2 * s, -8.2 * s, 9.4 * s, 16.4 * s, 5.2 * s);

    // Crown seam & rear adjust strap
    gfx.lineStyle(Math.max(0.8, 1.1 * s), head.accentColor, 0.58);
    gfx.lineBetween(-9.8 * s, 0, 5.2 * s, 0);
    gfx.fillStyle(head.accentColor, 0.85);
    gfx.fillCircle(hx * s, hy * s, 1.6 * s);
    return;
  }

  if (head.style === 'hazmat_mask') {
    // Sealed hood / dark mask brow rim
    gfx.fillStyle(head.secondaryColor, 0.95);
    gfx.fillCircle(hx * s, hy * s, 11.3 * s);
    gfx.lineStyle(Math.max(1, 1.5 * s), head.outlineColor, 0.95);
    gfx.strokeCircle(hx * s, hy * s, 11.3 * s);

    // Matte respirator faceplate housing
    gfx.fillStyle(head.primaryColor, 0.98);
    gfx.fillRoundedRect(2.2 * s, -7.2 * s, 7.6 * s, 14.4 * s, 2.8 * s);
    gfx.lineStyle(Math.max(0.9, 1.2 * s), head.outlineColor, 0.95);
    gfx.strokeRoundedRect(2.2 * s, -7.2 * s, 7.6 * s, 14.4 * s, 2.8 * s);

    // Dual side-angled filter canisters
    for (const fy of [-6.8, 6.8]) {
      gfx.fillStyle(head.secondaryColor, 0.98);
      gfx.fillCircle(8.4 * s, fy * s, 3.6 * s);
      gfx.lineStyle(Math.max(0.9, 1.3 * s), head.accentColor, 0.95);
      gfx.strokeCircle(8.4 * s, fy * s, 2.7 * s);
      gfx.fillStyle(head.glowColor, 0.72);
      gfx.fillCircle(8.4 * s, fy * s, 1.4 * s);
    }

    // Center exhale valve + visor strip highlight
    gfx.fillStyle(head.accentColor, 0.92);
    gfx.fillRect(5.2 * s, -3.8 * s, 2.2 * s, 7.6 * s);
    return;
  }

  if (head.style === 'nvg_visor') {
    // Stealth tactical shell
    gfx.fillStyle(head.primaryColor, 0.96);
    gfx.fillCircle(hx * s, hy * s, 11.2 * s);
    gfx.lineStyle(Math.max(1, 1.5 * s), head.outlineColor, 0.95);
    gfx.strokeCircle(hx * s, hy * s, 11.2 * s);

    // Helmet top rail band
    gfx.fillStyle(head.secondaryColor, 0.95);
    gfx.fillRoundedRect(-8.5 * s, -3 * s, 15.2 * s, 6 * s, 2 * s);

    // Front NVG bracket aligned to svg visor (5.5..8.7, -4..4)
    gfx.fillStyle(0x161b22, 1);
    gfx.fillRoundedRect(4.8 * s, -6.2 * s, 4.8 * s, 12.4 * s, 1.6 * s);
    gfx.lineStyle(Math.max(0.8, 1.1 * s), 0x495462, 0.9);
    gfx.strokeRoundedRect(4.8 * s, -6.2 * s, 4.8 * s, 12.4 * s, 1.6 * s);

    // Tri-lens glowing optics + outer halo
    for (const ly of [-4.1, 0, 4.1]) {
      const lx = ly === 0 ? 10.6 : 9.8;
      gfx.fillStyle(head.accentColor, 0.3);
      gfx.fillCircle(lx * s, ly * s, 3.2 * s);
      gfx.fillStyle(head.glowColor, 1);
      gfx.fillCircle(lx * s, ly * s, 1.65 * s);
      gfx.fillStyle(0xffffff, 0.85);
      gfx.fillCircle((lx - 0.3) * s, (ly - 0.4) * s, 0.65 * s);
    }
    return;
  }

  if (head.style === 'elite_beret') {
    // Dark rim headband
    gfx.fillStyle(head.secondaryColor, 0.98);
    gfx.fillCircle(hx * s, hy * s, 10.8 * s);
    gfx.lineStyle(Math.max(1, 1.4 * s), head.outlineColor, 0.95);
    gfx.strokeCircle(hx * s, hy * s, 10.8 * s);

    // Tilted crimson beret crown slightly offset toward top-left
    gfx.fillStyle(head.primaryColor, 0.98);
    gfx.fillEllipse(-4.2 * s, -1.6 * s, 22.8 * s, 19.6 * s);
    gfx.lineStyle(Math.max(0.9, 1.3 * s), head.outlineColor, 0.9);
    gfx.strokeEllipse(-4.2 * s, -1.6 * s, 22.8 * s, 19.6 * s);

    // Soft top highlight fold
    gfx.fillStyle(0xc92a2a, 0.55);
    gfx.fillEllipse(-5.8 * s, -4.2 * s, 12 * s, 6.2 * s);

    // Gold vanguard emblem badge on front-right brow
    gfx.fillStyle(head.accentColor, 1);
    gfx.fillTriangle(2.8 * s, 2.2 * s, 6.6 * s, 4.4 * s, 2.2 * s, 6.6 * s);
    gfx.fillStyle(0xfff3bf, 0.95);
    gfx.fillCircle(4 * s, 4.4 * s, 1.1 * s);
  }
}

/**
 * Shared factory creating layered back/top Graphics objects for BOTH gameplay Player
 * and SurvivorCustomizationScene preview. Graphics only rebuild when appearance or scale changes.
 */
export function createCosmeticLayers(scene, appearance = null, depthBase = 22, scale = 0.78) {
  const backGfx = scene.add.graphics();
  backGfx.setDepth(depthBase - 0.2);

  const topGfx = scene.add.graphics();
  topGfx.setDepth(depthBase + 0.4);

  let currentSpec = getAppearanceRenderSpec(appearance);
  let currentScale = scale;
  let currentKey = '';

  const redraw = (nextAppearance = currentSpec.equipped, nextScale = currentScale, force = false) => {
    const resolvedSpec = getAppearanceRenderSpec(nextAppearance);
    const resolvedScale =
      typeof nextScale === 'number' && Number.isFinite(nextScale) && nextScale > 0
        ? nextScale
        : currentScale;
    const nextKey = appearanceCacheKey(resolvedSpec, resolvedScale);

    if (!force && nextKey === currentKey) {
      return resolvedSpec;
    }

    currentSpec = resolvedSpec;
    currentScale = resolvedScale;
    currentKey = nextKey;

    drawBackCosmetic(backGfx, currentSpec.equipped, currentScale);
    drawTopCosmetic(topGfx, currentSpec.equipped, currentScale);
    return currentSpec;
  };

  redraw(appearance, scale, true);

  return {
    backGfx,
    topGfx,
    redraw,
    getSpec: () => currentSpec
  };
}
