import { ACHIEVEMENTS, COLORS, FONTS } from '../config.js';
import {
  CATEGORY_META,
  COSMETIC_CATEGORIES,
  getCategoryItems,
  getCosmeticItem,
  isAchievementUnlockMet
} from '../systems/CosmeticCatalog.js';
import { CosmeticSaveManager } from '../systems/CosmeticSaveManager.js';
import { getCharacterAbility, getAbilityHintPrefix } from '../systems/CharacterAbilities.js';
import { createCosmeticLayers, getAppearanceRenderSpec } from '../systems/SurvivorAppearanceSystem.js';
import { registerEntityAnimations } from '../entities/Player.js';
import {
  createButton,
  createIconButton,
  drawHorrorBackdrop,
  drawPanel,
  formatNumber,
  hasTexture,
  isTouchDevice,
  playSfx,
  showToast
} from '../ui/MenuUI.js';
import { readSafeAreaInsets } from '../utils/mobileLayout.js';

const ROTATE_STEP_RAD = Math.PI / 4;
const DEFAULT_PREVIEW_ANGLE = -0.35; // Slight angled top-down view showcasing helmet, visor, shoulders, and pack

function safeHex(num, fallback = '#7c8b68') {
  if (typeof num !== 'number' || !Number.isFinite(num)) return fallback;
  return `#${Math.max(0, Math.min(0xffffff, Math.round(num))).toString(16).padStart(6, '0')}`;
}

export class SurvivorCustomizationScene extends Phaser.Scene {
  constructor() {
    super('SurvivorCustomizationScene');
    this.returnTo = 'MainMenuScene';
    this.saveManager = null;
    this.cosmeticManager = null;
    this.activeCategory = COSMETIC_CATEGORIES[0];
    this.previewSelection = null;
    this.previewAngle = DEFAULT_PREVIEW_ANGLE;
    this.swayEnabled = true;

    this.backdrop = null;
    this._backdropSizeKey = '';
    this.content = null;
    this.previewShadow = null;
    this.previewSprite = null;
    this.cosmeticLayers = null;
    this.facingGfx = null;
    this.previewCenter = { x: 0, y: 0, radius: 80, scale: 2.5 };
    this._onResize = null;
  }

  init(data = {}) {
    this.returnTo = data && typeof data.returnTo === 'string' && data.returnTo
      ? data.returnTo
      : 'MainMenuScene';
  }

  create() {
    this.saveManager = this.registry.get('saveManager') || null;
    this.cosmeticManager = this.registry.get('cosmeticSaveManager') || new CosmeticSaveManager();

    if (!COSMETIC_CATEGORIES.includes(this.activeCategory)) {
      this.activeCategory = COSMETIC_CATEGORIES[0];
    }

    // Preview state is strictly isolated from equipped save state until BUY or EQUIP.
    this.previewSelection = { ...this.cosmeticManager.getEquippedAppearance() };
    this.previewAngle = DEFAULT_PREVIEW_ANGLE;

    const saveData = this._getSaveData();
    this.swayEnabled = !saveData.reducedEffects;

    registerEntityAnimations(this);

    this._buildUI(true);

    this._onResize = () => this._buildUI(true);
    this.scale.on('resize', this._onResize);

    this.events.once('shutdown', () => {
      if (this._onResize) {
        this.scale.off('resize', this._onResize);
        this._onResize = null;
      }
      this._destroyPreview();
      if (this.content) {
        this.content.destroy(true);
        this.content = null;
      }
      if (this.backdrop) {
        this.backdrop.destroy();
        this.backdrop = null;
      }
      this._backdropSizeKey = '';
    });
  }

  update(time) {
    if (!this.previewSprite || !this.previewSprite.scene) return;
    const sway = this.swayEnabled ? Math.sin(time * 0.0018) * 0.14 : 0;
    const angle = this.previewAngle + sway;
    this.previewSprite.setRotation(angle);
    this.cosmeticLayers?.backGfx?.setRotation(angle);
    this.cosmeticLayers?.topGfx?.setRotation(angle);
    this._drawFacingMarker(angle);
  }

  _destroyPreview() {
    if (this.previewShadow) {
      this.previewShadow.destroy();
      this.previewShadow = null;
    }
    if (this.previewSprite) {
      this.previewSprite.destroy();
      this.previewSprite = null;
    }
    if (this.cosmeticLayers) {
      this.cosmeticLayers.backGfx?.destroy();
      this.cosmeticLayers.topGfx?.destroy();
      this.cosmeticLayers = null;
    }
    if (this.facingGfx) {
      this.facingGfx.destroy();
      this.facingGfx = null;
    }
  }

  _getSaveData() {
    const raw = this.saveManager && typeof this.saveManager.getData === 'function'
      ? this.saveManager.getData()
      : null;
    return {
      coins: typeof raw?.coins === 'number' && Number.isFinite(raw.coins) ? raw.coins : 0,
      achievements: Array.isArray(raw?.achievements) ? raw.achievements : [],
      reducedEffects: Boolean(raw?.settings?.reducedEffects)
    };
  }

  _getEquipped() {
    return this.cosmeticManager.getEquippedAppearance();
  }

  _getSelectedId(category = this.activeCategory) {
    const equipped = this._getEquipped();
    const candidate = this.previewSelection?.[category];
    if (candidate && getCosmeticItem(category, candidate)) return candidate;
    return equipped[category];
  }

  _hasAnyPreviewDiff() {
    const equipped = this._getEquipped();
    return COSMETIC_CATEGORIES.some((cat) => this._getSelectedId(cat) !== equipped[cat]);
  }

  _getAchievementTitle(achievementId) {
    if (!achievementId) return 'ACHIEVEMENT';
    const def = ACHIEVEMENTS.find((a) => a.id === achievementId);
    if (def?.title) return def.title;
    return String(achievementId).replace(/_/g, ' ').toUpperCase();
  }

  _getUnlockText(item, state, achievements) {
    if (!item) return '';
    const isChar = item.category === 'characters';
    if (isChar) {
      const ab = getCharacterAbility(item.id);
      const abHint = `${ab.className} • ${ab.active.shortName} (${Math.round(ab.active.cooldownMs / 1000)}s)`;
      if (state === 'equipped') return `EQUIPPED — ${abHint}`;
      if (state === 'owned') return `OWNED — ${abHint}`;
      if (item.unlock?.type === 'default') return `DEFAULT — ${abHint}`;
    } else {
      if (state === 'equipped') return 'CURRENTLY EQUIPPED — COSMETIC ONLY';
      if (state === 'owned') return 'OWNED — COSMETIC ONLY (ZERO STAT CHANGES)';
      if (item.unlock?.type === 'default') return 'DEFAULT LOADOUT — COSMETIC ONLY';
    }

    const costStr = `${formatNumber(item.cost)} C`;
    if (item.unlock?.type === 'achievement_or_coins') {
      const achTitle = this._getAchievementTitle(item.unlock.achievementId);
      if (isAchievementUnlockMet(item, achievements)) {
        return `AWARD EARNED: ${achTitle}`;
      }
      return `UNLOCKS WITH: ${achTitle} OR ${costStr}`;
    }
    if (item.unlock?.type === 'achievement') {
      const achTitle = this._getAchievementTitle(item.unlock.achievementId);
      return `UNLOCKS WITH: ${achTitle}`;
    }
    return isChar ? `UNLOCKS FOR: ${costStr}` : `UNLOCKS FOR: ${costStr} — COSMETIC ONLY`;
  }

  _playCoinSfx() {
    const audio = this.registry.get('audioManager');
    if (audio && typeof audio.playSfx === 'function') {
      try {
        audio.playSfx('coin');
        return;
      } catch {
        // Fallback below
      }
    }
    playSfx(this, 'button_click');
  }

  _notifyGameScene() {
    try {
      const gameScene = this.scene.get('GameScene');
      const appearance = this.cosmeticManager.getEquippedAppearance();
      if (typeof gameScene?.applyAppearance === 'function') {
        gameScene.applyAppearance(appearance);
      } else if (gameScene?.player && typeof gameScene.player.setAppearance === 'function') {
        gameScene.player.setAppearance(appearance);
      }
    } catch {
      // GameScene may not be active
    }
  }

  _handleSelectItem(category, itemId) {
    if (!getCosmeticItem(category, itemId)) return;
    if (!this.previewSelection) {
      this.previewSelection = { ...this._getEquipped() };
    }
    this.previewSelection[category] = itemId;
    playSfx(this, 'button_click');
    this._buildUI(false);
  }

  _handleEquip(category, item) {
    if (!item) return;
    const res = this.cosmeticManager.equipItem(category, item.id, this.saveManager);
    if (!res.ok) {
      playSfx(this, 'button_click');
      showToast(this, 'ITEM LOCKED', COLORS.bloodHex, 64);
      return;
    }
    this.previewSelection[category] = item.id;
    playSfx(this, 'button_click');
    this._notifyGameScene();
    showToast(this, `EQUIPPED: ${item.name}`, COLORS.greenHex, 64);
    this._buildUI(false);
  }

  _handlePurchase(category, item) {
    if (!item) return;
    const res = this.cosmeticManager.purchaseItem(category, item.id, this.saveManager);
    if (!res.ok) {
      playSfx(this, 'button_click');
      const msg = res.reason === 'insufficient_coins'
        ? `NEED ${formatNumber(item.cost)} COINS`
        : 'CANNOT PURCHASE';
      showToast(this, msg, COLORS.bloodHex, 64);
      return;
    }

    // Auto-equip immediately upon purchase for instant gratification.
    this.cosmeticManager.equipItem(category, item.id, this.saveManager);
    this.previewSelection[category] = item.id;
    this._playCoinSfx();
    this._notifyGameScene();
    showToast(this, `PURCHASED & EQUIPPED: ${item.name}`, COLORS.goldHex, 64);
    this._buildUI(false);
  }

  _handleRotate(deltaRad) {
    this.previewAngle += deltaRad;
    this._drawFacingMarker(this.previewAngle);
  }

  _drawFacingMarker(angle) {
    if (!this.facingGfx || !this.facingGfx.scene) return;
    const { x, y, radius } = this.previewCenter;
    this.facingGfx.clear();
    const outerR = Math.max(24, radius - 4);
    const tipR = outerR - 8;
    const ax = x + Math.cos(angle) * tipR;
    const ay = y + Math.sin(angle) * tipR;
    const perpX = -Math.sin(angle) * 5;
    const perpY = Math.cos(angle) * 5;
    const baseX = x + Math.cos(angle) * outerR;
    const baseY = y + Math.sin(angle) * outerR;

    this.facingGfx.fillStyle(COLORS.amber, 0.85);
    this.facingGfx.fillTriangle(ax, ay, baseX + perpX, baseY + perpY, baseX - perpX, baseY - perpY);
  }

  _computeLayout(width, height, safe) {
    const isShortLandscape = width > height && height < 540;
    const isPortrait = height > width;
    const mode = isShortLandscape ? 'short-landscape' : isPortrait ? 'portrait' : 'desktop';

    const availW = Math.max(280, width - safe.left - safe.right);
    const availH = Math.max(260, height - safe.top - safe.bottom);

    if (mode === 'short-landscape') {
      const headerContentH = Math.max(40, Math.min(48, Math.round(availH * 0.13)));
      const headerBottom = safe.top + headerContentH;
      const padX = 10;
      const padY = 8;
      const colGap = 12;
      const bodyW = availW - padX * 2;
      const bodyH = Math.max(220, availH - headerContentH - padY * 2);
      const bodyX = safe.left + padX;
      const bodyY = headerBottom + padY;

      const leftW = Math.round(bodyW * 0.38);
      const rightW = bodyW - leftW - colGap;
      const leftPanel = { x: bodyX, y: bodyY, w: leftW, h: bodyH };
      const rightX = bodyX + leftW + colGap;

      const tabH = bodyH < 305 ? 32 : 36;
      const tabGap = 6;
      const actionH = bodyH < 305 ? 74 : 80;
      const rowGap = bodyH < 305 ? 6 : 8;

      const tabsRect = { x: rightX, y: bodyY, w: rightW, h: tabH };
      const actionRect = { x: rightX, y: bodyY + bodyH - actionH, w: rightW, h: actionH };
      const gridRect = {
        x: rightX,
        y: tabsRect.y + tabH + rowGap,
        w: rightW,
        h: Math.max(110, actionRect.y - rowGap - (tabsRect.y + tabH + rowGap))
      };

      return { mode, headerContentH, headerBottom, leftPanel, tabsRect, gridRect, actionRect, tabGap };
    }

    if (mode === 'portrait') {
      const headerContentH = 52;
      const headerBottom = safe.top + headerContentH;
      const padX = 12;
      const padY = 10;
      const rowGap = 10;
      const bodyW = availW - padX * 2;
      const bodyH = Math.max(360, availH - headerContentH - padY * 2);
      const bodyX = safe.left + padX;
      const bodyY = headerBottom + padY;

      const previewH = Math.round(Phaser.Math.Clamp(bodyH * 0.34, 190, 270));
      const tabH = 38;
      const actionH = bodyW < 360 ? 124 : 118;

      const leftPanel = { x: bodyX, y: bodyY, w: bodyW, h: previewH };
      const tabsRect = { x: bodyX, y: bodyY + previewH + rowGap, w: bodyW, h: tabH };
      const actionRect = { x: bodyX, y: bodyY + bodyH - actionH, w: bodyW, h: actionH };
      const gridRect = {
        x: bodyX,
        y: tabsRect.y + tabH + rowGap,
        w: bodyW,
        h: Math.max(130, actionRect.y - rowGap - (tabsRect.y + tabH + rowGap))
      };

      return { mode, headerContentH, headerBottom, leftPanel, tabsRect, gridRect, actionRect, tabGap: 6 };
    }

    // Desktop balanced 2-column layout
    const headerContentH = 64;
    const headerBottom = safe.top + headerContentH;
    const padX = 20;
    const padY = 18;
    const colGap = 20;
    const maxContainerW = Math.min(availW - padX * 2, 1120);
    const maxContainerH = Math.min(availH - headerContentH - padY * 2, 600);
    const bodyX = Math.round(safe.left + (availW - maxContainerW) / 2);
    const bodyY = Math.round(headerBottom + (availH - headerContentH - maxContainerH) / 2);

    const leftW = Math.round(maxContainerW * 0.40);
    const rightW = maxContainerW - leftW - colGap;
    const leftPanel = { x: bodyX, y: bodyY, w: leftW, h: maxContainerH };
    const rightX = bodyX + leftW + colGap;

    const tabH = 44;
    const actionH = 104;
    const rowGap = 14;

    const tabsRect = { x: rightX, y: bodyY, w: rightW, h: tabH };
    const actionRect = { x: rightX, y: bodyY + maxContainerH - actionH, w: rightW, h: actionH };
    const gridRect = {
      x: rightX,
      y: tabsRect.y + tabH + rowGap,
      w: rightW,
      h: Math.max(200, actionRect.y - rowGap - (tabsRect.y + tabH + rowGap))
    };

    return { mode, headerContentH, headerBottom, leftPanel, tabsRect, gridRect, actionRect, tabGap: 8 };
  }

  _buildUI(rebuildBackdrop = false) {
    this._destroyPreview();
    if (this.content) {
      this.content.destroy(true);
      this.content = null;
    }

    const width = this.scale.width;
    const height = this.scale.height;
    const safe = readSafeAreaInsets();
    const layout = this._computeLayout(width, height, safe);
    const { mode, headerContentH, headerBottom, leftPanel, tabsRect, gridRect, actionRect, tabGap } = layout;
    const compact = mode !== 'desktop';

    const saveData = this._getSaveData();
    const { coins, achievements } = saveData;
    const equipped = this._getEquipped();
    const items = getCategoryItems(this.activeCategory);
    const selectedId = this._getSelectedId(this.activeCategory);
    const selectedItem = getCosmeticItem(this.activeCategory, selectedId) || items[0] || null;
    const selectedState = selectedItem
      ? this.cosmeticManager.getItemState(this.activeCategory, selectedItem.id, { coins, achievements })
      : 'locked';

    const sizeKey = `${width}x${height}`;
    if (rebuildBackdrop || !this.backdrop || this._backdropSizeKey !== sizeKey) {
      if (this.backdrop) {
        this.backdrop.destroy();
        this.backdrop = null;
      }
      this.backdrop = drawHorrorBackdrop(this, width, height, {
        accentColor: COLORS.amber,
        secondaryColor: COLORS.olive
      });
      this._backdropSizeKey = sizeKey;
    }

    this.content = this.add.container(0, 0);

    // --- Compact Fixed Header ---
    const headerCenterY = safe.top + headerContentH / 2;
    const headerGfx = this.add.graphics();
    headerGfx.fillStyle(0x0b0d12, 0.94);
    headerGfx.fillRect(0, 0, width, headerBottom);
    headerGfx.fillStyle(COLORS.amber, 0.55);
    headerGfx.fillRect(0, headerBottom - 2, width, 2);
    this.content.add(headerGfx);

    const backSize = mode === 'short-landscape' ? 34 : compact ? 38 : 42;
    const backX = safe.left + (compact ? 10 : 18) + backSize / 2;
    const backBtn = createIconButton(this, {
      x: backX,
      y: headerCenterY,
      size: backSize,
      icon: 'icon_arrow_left',
      glyph: '<',
      onClick: () => this.scene.start(this.returnTo)
    });
    this.content.add(backBtn);

    const titleX = backX + backSize / 2 + (compact ? 10 : 14);
    const titleLabel = mode === 'desktop' ? 'SURVIVOR LOADOUT' : 'SURVIVOR';
    const titleText = this.add.text(titleX, headerCenterY, titleLabel, {
      fontFamily: FONTS.display,
      fontSize: mode === 'short-landscape' ? '18px' : compact ? '20px' : '25px',
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: compact ? 1.5 : 2.5
    }).setOrigin(0, 0.5);
    this.content.add(titleText);

    // Coin pill top-right
    const rightPad = safe.right + (compact ? 10 : 18);
    const coinPillW = mode === 'short-landscape' ? 96 : compact ? 102 : 134;
    const coinPillH = mode === 'short-landscape' ? 28 : 34;
    const coinCenterX = width - rightPad - coinPillW / 2;
    const coinGfx = this.add.graphics();
    drawPanel(
      coinGfx,
      coinCenterX - coinPillW / 2,
      headerCenterY - coinPillH / 2,
      coinPillW,
      coinPillH,
      COLORS.gold,
      7,
      0x1e190b,
      0.95,
      0.9,
      1.5
    );
    this.content.add(coinGfx);

    if (hasTexture(this, 'pickup_coin')) {
      const cIcon = this.add.image(coinCenterX - coinPillW / 2 + 16, headerCenterY, 'pickup_coin')
        .setDisplaySize(mode === 'short-landscape' ? 15 : 18, mode === 'short-landscape' ? 15 : 18);
      this.content.add(cIcon);
    }
    const coinText = this.add.text(
      coinCenterX + (hasTexture(this, 'pickup_coin') ? 9 : 0),
      headerCenterY,
      formatNumber(coins),
      {
        fontFamily: FONTS.display,
        fontSize: mode === 'short-landscape' ? '14px' : compact ? '15px' : '18px',
        fontStyle: 'bold',
        color: COLORS.goldHex
      }
    ).setOrigin(0.5);
    this.content.add(coinText);

    // Convenient ARMORY button adjacent to coin pill
    const armoryW = mode === 'short-landscape' ? 84 : compact ? 82 : 122;
    const armoryH = mode === 'short-landscape' ? 28 : 34;
    const armoryX = coinCenterX - coinPillW / 2 - (compact ? 8 : 12) - armoryW / 2;
    const armoryBtn = createButton(this, {
      x: armoryX,
      y: headerCenterY,
      width: armoryW,
      height: armoryH,
      label: 'ARMORY',
      icon: mode === 'desktop' ? 'icon_gun' : null,
      iconSize: 16,
      variant: 'amber',
      fontSize: mode === 'short-landscape' ? 11 : compact ? 12 : 14,
      radius: 6,
      paddingX: 8,
      onClick: () => this.scene.start('ShopScene')
    });
    this.content.add(armoryBtn);

    const maxTitleW = Math.max(40, armoryX - armoryW / 2 - 8 - titleX);
    if (titleText.width > maxTitleW) {
      titleText.setScale(Math.max(0.7, maxTitleW / titleText.width));
    }

    // --- LEFT (or TOP on portrait): Live Top-Down Character Preview ---
    this._buildPreviewPanel(leftPanel, mode, selectedItem, equipped);

    // --- RIGHT (or BELOW on portrait): Category Tabs ---
    const tabCount = COSMETIC_CATEGORIES.length;
    const tabW = Math.floor((tabsRect.w - tabGap * (tabCount - 1)) / tabCount);
    const totalTabW = tabW * tabCount + tabGap * (tabCount - 1);
    const tabStartX = tabsRect.x + Math.round((tabsRect.w - totalTabW) / 2);

    COSMETIC_CATEGORIES.forEach((cat, idx) => {
      const meta = CATEGORY_META[cat] || { label: cat.toUpperCase(), shortLabel: cat.toUpperCase() };
      const isSelectedCat = cat === this.activeCategory;
      const isPreviewDiff = this._getSelectedId(cat) !== equipped[cat];
      const useFullLabel = mode === 'desktop' && tabW >= 128;
      const baseLabel = useFullLabel ? meta.label : meta.shortLabel;
      const label = isPreviewDiff ? `${baseLabel} *` : baseLabel;

      const tabBtn = createButton(this, {
        x: tabStartX + idx * (tabW + tabGap) + tabW / 2,
        y: tabsRect.y + tabsRect.h / 2,
        width: tabW,
        height: tabsRect.h,
        label,
        variant: isSelectedCat ? 'amber' : 'secondary',
        selected: isSelectedCat,
        fontSize: mode === 'short-landscape' ? 11 : compact ? 12 : 13,
        radius: 6,
        paddingX: 6,
        onClick: () => {
          this.activeCategory = cat;
          this._buildUI(false);
        }
      });
      this.content.add(tabBtn);
    });

    // --- Item Grid ---
    this._buildItemGrid(gridRect, items, selectedId, equipped, coins, achievements, mode);

    // --- Selected Item Action Bar ---
    this._buildActionBar(actionRect, selectedItem, selectedState, coins, achievements, mode);
  }

  _buildPreviewPanel(panelRect, mode, selectedItem, equipped) {
    const compact = mode !== 'desktop';
    const isPreviewDiff = this._hasAnyPreviewDiff();
    const previewAppearance = {};
    for (const cat of COSMETIC_CATEGORIES) {
      previewAppearance[cat] = this._getSelectedId(cat);
    }

    const panelGfx = this.add.graphics();
    drawPanel(
      panelGfx,
      panelRect.x,
      panelRect.y,
      panelRect.w,
      panelRect.h,
      isPreviewDiff ? COLORS.amber : COLORS.steel,
      10,
      0x0e1116,
      0.95,
      isPreviewDiff ? 0.88 : 0.65,
      isPreviewDiff ? 2 : 1.5
    );
    this.content.add(panelGfx);

    // Caption area reserved at bottom of preview panel
    const captionH = mode === 'short-landscape' ? 38 : mode === 'portrait' ? 34 : 50;
    const topBarH = mode === 'short-landscape' ? 24 : mode === 'portrait' ? 22 : 30;
    const stageTop = panelRect.y + topBarH;
    const stageBottom = panelRect.y + panelRect.h - captionH - 4;
    const stageH = Math.max(96, stageBottom - stageTop);
    const stageW = panelRect.w - 16;

    const cx = Math.round(panelRect.x + panelRect.w / 2);
    const cy = Math.round(stageTop + stageH / 2);
    const arenaR = Math.floor(Math.min(stageW, stageH) * 0.45);
    const maxScale = mode === 'desktop' ? 3.15 : mode === 'short-landscape' ? 2.8 : 2.55;
    const minScale = mode === 'short-landscape' ? 2.0 : 1.75;
    const previewScale = Phaser.Math.Clamp((arenaR * 1.92) / 86, minScale, maxScale);

    this.previewCenter = { x: cx, y: cy, radius: arenaR, scale: previewScale };

    // Top-left mini status tag
    const tagText = this.add.text(
      panelRect.x + 12,
      panelRect.y + (topBarH / 2) + 2,
      isPreviewDiff ? 'PREVIEW MODE' : 'EQUIPPED LOOK',
      {
        fontFamily: FONTS.display,
        fontSize: compact ? '10px' : '11px',
        fontStyle: 'bold',
        color: isPreviewDiff ? COLORS.amberHex : COLORS.greenHex,
        letterSpacing: 1.2
      }
    ).setOrigin(0, 0.5);
    this.content.add(tagText);

    // Reset preview button top-right (active when previewing unequipped items)
    if (isPreviewDiff) {
      const resetW = compact ? 52 : 66;
      const resetH = compact ? 20 : 24;
      const resetBtn = createButton(this, {
        x: panelRect.x + panelRect.w - 10 - resetW / 2,
        y: panelRect.y + topBarH / 2 + 2,
        width: resetW,
        height: resetH,
        label: 'RESET',
        variant: 'ghost',
        fontSize: compact ? 9 : 11,
        radius: 5,
        paddingX: 4,
        onClick: () => {
          this.previewSelection = { ...this._getEquipped() };
          this._buildUI(false);
        }
      });
      this.content.add(resetBtn);
    }

    // Tactical dark grid arena floor circle matching real in-game ground contrast
    const arenaGfx = this.add.graphics();
    // Outer ambient ring
    arenaGfx.fillStyle(0x090c0f, 0.9);
    arenaGfx.fillCircle(cx, cy, arenaR + 4);
    // Ground floor (tactical asphalt/olive-charcoal matching gameplay terrain)
    arenaGfx.fillStyle(0x23292d, 1);
    arenaGfx.fillCircle(cx, cy, arenaR);
    // Inner subtle ring
    arenaGfx.fillStyle(0x2b3237, 0.55);
    arenaGfx.fillCircle(cx, cy, arenaR * 0.72);

    // Crosshair & tactical grid clipped softly inside arena floor
    const gridStep = Math.max(16, Math.round(arenaR * 0.36));
    arenaGfx.lineStyle(1, 0x3b464d, 0.38);
    for (let offset = -2; offset <= 2; offset++) {
      const d = offset * gridStep;
      if (Math.abs(d) >= arenaR - 4) continue;
      const chord = Math.sqrt(Math.max(0, arenaR * arenaR - d * d)) - 3;
      arenaGfx.lineBetween(cx - chord, cy + d, cx + chord, cy + d);
      arenaGfx.lineBetween(cx + d, cy - chord, cx + d, cy + chord);
    }

    // Subtle concentric range ring
    arenaGfx.lineStyle(1, 0x6c7d87, 0.32);
    arenaGfx.strokeCircle(cx, cy, arenaR * 0.62);

    // Outer tactical rim with accent ticks
    arenaGfx.lineStyle(2, isPreviewDiff ? COLORS.amber : 0x5c6b73, isPreviewDiff ? 0.75 : 0.65);
    arenaGfx.strokeCircle(cx, cy, arenaR);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      arenaGfx.lineStyle(2, 0x9aa8b0, 0.55);
      arenaGfx.lineBetween(
        cx + Math.cos(a) * (arenaR - 5),
        cy + Math.sin(a) * (arenaR - 5),
        cx + Math.cos(a) * (arenaR + 2),
        cy + Math.sin(a) * (arenaR + 2)
      );
    }
    this.content.add(arenaGfx);

    // Facing indicator marker (updated dynamically in update())
    this.facingGfx = this.add.graphics();
    this.facingGfx.setDepth(11);
    this._drawFacingMarker(this.previewAngle);

    // Ground contact shadow matching Player.js proportion
    const shadowScale = previewScale / 0.78;
    this.previewShadow = this.add.ellipse(
      cx,
      cy + Math.round(6 * shadowScale * 0.6),
      Math.round(40 * shadowScale * 0.86),
      Math.round(24 * shadowScale * 0.86),
      0x000000,
      0.42
    );
    this.previewShadow.setDepth(11.5);

    // Exact same top-down in-game player_sheet sprite + shared cosmetic layers!
    const spec = getAppearanceRenderSpec(previewAppearance);
    this.cosmeticLayers = createCosmeticLayers(this, previewAppearance, 12, previewScale);
    this.cosmeticLayers.backGfx?.setPosition(cx, cy);
    this.cosmeticLayers.backGfx?.setRotation(this.previewAngle);
    this.cosmeticLayers.topGfx?.setPosition(cx, cy);
    this.cosmeticLayers.topGfx?.setRotation(this.previewAngle);

    const texKey = hasTexture(this, 'player_sheet') ? 'player_sheet' : '__DEFAULT';
    this.previewSprite = this.add.sprite(cx, cy, texKey, 0);
    this.previewSprite.setOrigin(0.5, 0.5);
    this.previewSprite.setScale(previewScale);
    this.previewSprite.setRotation(this.previewAngle);
    this.previewSprite.setDepth(12);
    if (spec.baseTint !== 0xffffff) {
      this.previewSprite.setTint(spec.baseTint);
    } else {
      this.previewSprite.clearTint();
    }
    if (this.anims.exists('player_idle')) {
      this.previewSprite.play('player_idle', true);
    }

    // Rotate left / right & subtle idle sway controls flanking the arena
    const rotSize = mode === 'short-landscape' ? 30 : compact ? 32 : 36;
    const ctrlY = mode === 'portrait'
      ? cy
      : Math.min(stageBottom - rotSize / 2 - 2, cy + arenaR - rotSize / 2 + 4);
    const leftCtrlX = mode === 'portrait'
      ? Math.max(panelRect.x + 12 + rotSize / 2, cx - arenaR - 18 - rotSize / 2)
      : panelRect.x + 12 + rotSize / 2;
    const rightCtrlX = mode === 'portrait'
      ? Math.min(panelRect.x + panelRect.w - 12 - rotSize / 2, cx + arenaR + 18 + rotSize / 2)
      : panelRect.x + panelRect.w - 12 - rotSize / 2;

    const rotLeftBtn = createIconButton(this, {
      x: leftCtrlX,
      y: ctrlY,
      size: rotSize,
      glyph: '⟲',
      borderColor: 0x5c6b73,
      bgColor: 0x13181f,
      onClick: () => this._handleRotate(-ROTATE_STEP_RAD)
    });
    const rotRightBtn = createIconButton(this, {
      x: rightCtrlX,
      y: ctrlY,
      size: rotSize,
      glyph: '⟳',
      borderColor: 0x5c6b73,
      bgColor: 0x13181f,
      onClick: () => this._handleRotate(ROTATE_STEP_RAD)
    });
    this.content.add(rotLeftBtn);
    this.content.add(rotRightBtn);

    // Compact sway toggle button tucked neatly on left side in portrait or bottom-center in non-portrait
    const swayW = mode === 'short-landscape' ? 68 : mode === 'portrait' ? 68 : 82;
    const swayH = mode === 'short-landscape' ? 22 : 24;
    const swayX = mode === 'portrait'
      ? panelRect.x + panelRect.w - 12 - swayW / 2
      : cx;
    const swayY = mode === 'portrait'
      ? panelRect.y + topBarH + swayH / 2 + 4
      : stageBottom - swayH / 2;

    const swayBtn = createButton(this, {
      x: swayX,
      y: swayY,
      width: swayW,
      height: swayH,
      label: this.swayEnabled ? 'SWAY ON' : 'SWAY OFF',
      variant: this.swayEnabled ? 'secondary' : 'ghost',
      selected: this.swayEnabled,
      fontSize: mode === 'short-landscape' ? 9 : 10,
      radius: 5,
      paddingX: 4,
      onClick: () => {
        this.swayEnabled = !this.swayEnabled;
        this._buildUI(false);
      }
    });
    this.content.add(swayBtn);

    // Compact caption below preview
    const capY = panelRect.y + panelRect.h - captionH / 2 - 2;
    const isSelectedEquipped = selectedItem && equipped[this.activeCategory] === selectedItem.id;
    const captionName = selectedItem ? selectedItem.name : 'SURVIVOR';
    const nameColor = selectedItem
      ? (isSelectedEquipped ? COLORS.boneHex : COLORS.amberHex)
      : COLORS.boneHex;

    const capTitle = this.add.text(
      cx,
      capY - (mode === 'desktop' ? 10 : 8),
      captionName,
      {
        fontFamily: FONTS.display,
        fontSize: mode === 'short-landscape' ? '13px' : compact ? '13px' : '16px',
        fontStyle: 'bold',
        color: nameColor,
        letterSpacing: 1
      }
    ).setOrigin(0.5);
    this.content.add(capTitle);

    const capSubStr = this.activeCategory === 'characters'
      ? (() => {
        const ab = getCharacterAbility(this.previewSelection?.characters || 'default');
        const hintPrefix = getAbilityHintPrefix(isTouchDevice());
        return `CLASS: ${ab.className}  •  ${hintPrefix} ${ab.active.name}`;
      })()
      : 'TOP-DOWN GAMEPLAY PREVIEW — COSMETIC ONLY';

    const capSub = this.add.text(
      cx,
      capY + (mode === 'desktop' ? 10 : 8),
      capSubStr,
      {
        fontFamily: FONTS.body,
        fontSize: mode === 'short-landscape' ? '10px' : compact ? '10px' : '11px',
        fontStyle: 'bold',
        color: this.activeCategory === 'characters' ? COLORS.amberHex : '#E2E8F0'
      }
    ).setOrigin(0.5);
    if (capSub.width > panelRect.w - 18) {
      capSub.setScale(Math.max(0.72, (panelRect.w - 18) / capSub.width));
    }
    this.content.add(capSub);
  }

  _buildItemGrid(gridRect, items, selectedId, equipped, coins, achievements, mode) {
    const compact = mode !== 'desktop';
    const count = items.length;
    if (count === 0) return;

    // Smart balanced columns: 2×2 for 4 items, 3×2 for 5-6 items on wide panels, 2 cols on narrow portrait.
    let cols = 2;
    if (mode === 'portrait') {
      cols = gridRect.w >= 420 && count >= 5 ? 3 : 2;
    } else {
      cols = count >= 5 && gridRect.w >= 360 ? 3 : 2;
    }
    const rows = Math.ceil(count / cols);
    const gap = mode === 'short-landscape' ? 8 : compact ? 8 : 12;

    const cardW = Math.floor((gridRect.w - gap * (cols - 1)) / cols);
    const cardH = Math.floor((gridRect.h - gap * (rows - 1)) / rows);
    const usedW = cardW * cols + gap * (cols - 1);
    const startX = gridRect.x + Math.round((gridRect.w - usedW) / 2);

    items.forEach((item, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = startX + col * (cardW + gap);
      const y = gridRect.y + row * (cardH + gap);

      const state = this.cosmeticManager.getItemState(this.activeCategory, item.id, { coins, achievements });
      const isSelected = item.id === selectedId;
      const isEquipped = equipped[this.activeCategory] === item.id;
      const isAwardItem = item.unlock?.type === 'achievement_or_coins' || item.unlock?.type === 'achievement';

      const card = this._createItemCard({
        x,
        y,
        w: cardW,
        h: cardH,
        item,
        state,
        isSelected,
        isEquipped,
        isAwardItem,
        mode
      });
      this.content.add(card);
    });
  }

  _createItemCard({ x, y, w, h, item, state, isSelected, isEquipped, isAwardItem, mode }) {
    const compact = mode !== 'desktop';
    const container = this.add.container(x, y);

    let fillColor = 0x13171f;
    let borderColor = 0x454f5b;
    let borderWidth = 1.5;
    let borderAlpha = 0.78;

    if (state === 'equipped') {
      fillColor = 0x112018;
      borderColor = COLORS.green;
      borderAlpha = 0.92;
    } else if (state === 'owned') {
      fillColor = 0x151b24;
      borderColor = 0x627385;
    } else if (state === 'available') {
      fillColor = 0x17181c;
      borderColor = 0x99741f;
    } else {
      fillColor = 0x101318;
      borderColor = 0x343a42;
      borderAlpha = 0.68;
    }

    if (isSelected) {
      borderColor = isEquipped ? COLORS.green : COLORS.amber;
      borderWidth = 2.5;
      borderAlpha = 1;
    }

    const bg = this.add.graphics();
    drawPanel(bg, 0, 0, w, h, borderColor, 8, fillColor, 0.96, borderAlpha, borderWidth);

    // Top accent stripe matching item accentColor
    const stripeColor = typeof item.accentColor === 'number' ? item.accentColor : COLORS.steel;
    bg.fillStyle(stripeColor, isSelected ? 0.95 : 0.68);
    bg.fillRoundedRect(2, 2, Math.max(4, w - 4), 4, { tl: 6, tr: 6, bl: 0, br: 0 });
    container.add(bg);

    // Color swatch displaying previewColor + accentColor trim
    const swatchSize = Math.min(mode === 'short-landscape' ? 30 : compact ? 32 : 42, Math.round(h * 0.44));
    const swatchX = 10;
    const swatchY = 12;
    const swatchGfx = this.add.graphics();
    const pCol = typeof item.previewColor === 'number' ? item.previewColor : 0x495057;
    const aCol = typeof item.accentColor === 'number' ? item.accentColor : 0xadb5bd;

    swatchGfx.fillStyle(0x090b0e, 0.9);
    swatchGfx.fillRoundedRect(swatchX - 1, swatchY - 1, swatchSize + 2, swatchSize + 2, 7);
    swatchGfx.fillStyle(pCol, 1);
    swatchGfx.fillRoundedRect(swatchX, swatchY, swatchSize, swatchSize, 6);
    // Diagonal/bottom tactical accent corner on swatch
    swatchGfx.fillStyle(aCol, 0.95);
    swatchGfx.fillTriangle(
      swatchX + swatchSize,
      swatchY + swatchSize * 0.35,
      swatchX + swatchSize,
      swatchY + swatchSize,
      swatchX + swatchSize * 0.35,
      swatchY + swatchSize
    );
    swatchGfx.lineStyle(1.5, aCol, 0.72);
    swatchGfx.strokeRoundedRect(swatchX, swatchY, swatchSize, swatchSize, 6);
    container.add(swatchGfx);

    // Subtle status pill on top-right when award-eligible or previewing
    if (isSelected && !isEquipped) {
      const pTag = this.add.text(w - 8, 12, 'VIEW', {
        fontFamily: FONTS.display,
        fontSize: '10px',
        fontStyle: 'bold',
        color: COLORS.amberHex,
        letterSpacing: 0.7
      }).setOrigin(1, 0);
      container.add(pTag);
    } else if (isAwardItem && state !== 'equipped' && state !== 'owned') {
      const aTag = this.add.text(w - 8, 12, 'AWARD', {
        fontFamily: FONTS.display,
        fontSize: '10px',
        fontStyle: 'bold',
        color: COLORS.goldHex,
        letterSpacing: 0.7
      }).setOrigin(1, 0);
      container.add(aTag);
    }

    // Item name positioned neatly beside swatch (or compact stacked if card is very narrow)
    const stackedName = w < 145;
    const nameX = stackedName ? 10 : swatchX + swatchSize + 9;
    const nameY = stackedName ? swatchY + swatchSize + 6 : 12;
    const nameMaxW = stackedName ? w - 20 : w - nameX - 8;

    const nameText = this.add.text(nameX, nameY, item.name, {
      fontFamily: FONTS.display,
      fontSize: mode === 'short-landscape' ? (stackedName ? '11px' : '12px') : compact ? '12px' : '15px',
      fontStyle: 'bold',
      color: state === 'locked' && !isSelected ? '#cbd5e1' : '#E2E8F0',
      wordWrap: { width: Math.max(48, nameMaxW), useAdvancedWrap: true },
      lineSpacing: 1
    }).setOrigin(0, 0);
    // Prevent overly tall wrapping from hitting the badge row
    const maxNameBottom = h - (mode === 'short-landscape' ? 28 : 32);
    if (nameY + nameText.height > maxNameBottom) {
      const scale = Math.max(0.76, (maxNameBottom - nameY) / Math.max(1, nameText.height));
      nameText.setScale(scale);
    }
    container.add(nameText);

    // State badge bar pinned cleanly at bottom of card
    const badgeH = mode === 'short-landscape' ? 20 : compact ? 22 : 24;
    const badgeY = h - badgeH - 7;
    const badgeW = w - 16;
    let badgeText = '';
    let badgeFill = 0x1e242c;
    let badgeBorder = 0x495057;
    let badgeColorHex = COLORS.steelHex;

    if (state === 'equipped') {
      badgeText = 'EQUIPPED';
      badgeFill = 0x193f26;
      badgeBorder = COLORS.green;
      badgeColorHex = COLORS.greenHex;
    } else if (state === 'owned') {
      badgeText = 'OWNED';
      badgeFill = 0x1b2733;
      badgeBorder = 0x74c0fc;
      badgeColorHex = COLORS.cyanHex;
    } else if (state === 'available') {
      badgeText = `${formatNumber(item.cost)} C`;
      badgeFill = 0x2c220c;
      badgeBorder = COLORS.gold;
      badgeColorHex = COLORS.goldHex;
    } else {
      badgeText = isAwardItem && item.cost > 0
        ? `AWARD / ${formatNumber(item.cost)} C`
        : `${formatNumber(item.cost)} C`;
      badgeFill = 0x181b20;
      badgeBorder = 0x3f464e;
      badgeColorHex = '#8d959e';
    }

    const badgeGfx = this.add.graphics();
    badgeGfx.fillStyle(badgeFill, 0.96);
    badgeGfx.fillRoundedRect(8, badgeY, badgeW, badgeH, 5);
    badgeGfx.lineStyle(1, badgeBorder, 0.85);
    badgeGfx.strokeRoundedRect(8, badgeY, badgeW, badgeH, 5);
    container.add(badgeGfx);

    const bText = this.add.text(w / 2, badgeY + badgeH / 2, badgeText, {
      fontFamily: FONTS.display,
      fontSize: mode === 'short-landscape' ? '10px' : compact ? '10px' : '12px',
      fontStyle: 'bold',
      color: badgeColorHex,
      letterSpacing: 0.9
    }).setOrigin(0.5);
    if (bText.width > badgeW - 8) {
      bText.setScale(Math.max(0.76, (badgeW - 8) / bText.width));
    }
    container.add(bText);

    // Subtle hit zone on top of card
    const hitZone = this.add.zone(w / 2, h / 2, w, h).setInteractive({ useHandCursor: true });
    container.add(hitZone);

    hitZone.on('pointerover', () => {
      if (!isSelected) {
        drawPanel(bg, 0, 0, w, h, COLORS.bone, 8, fillColor, 0.98, 0.9, 2);
        bg.fillStyle(stripeColor, 0.9);
        bg.fillRoundedRect(2, 2, Math.max(4, w - 4), 4, { tl: 6, tr: 6, bl: 0, br: 0 });
      }
    });
    hitZone.on('pointerout', () => {
      container.setScale(1);
      drawPanel(bg, 0, 0, w, h, borderColor, 8, fillColor, 0.96, borderAlpha, borderWidth);
      bg.fillStyle(stripeColor, isSelected ? 0.95 : 0.68);
      bg.fillRoundedRect(2, 2, Math.max(4, w - 4), 4, { tl: 6, tr: 6, bl: 0, br: 0 });
    });
    hitZone.on('pointerdown', () => container.setScale(0.98));
    hitZone.on('pointerup', () => {
      container.setScale(1);
      this._handleSelectItem(this.activeCategory, item.id);
    });

    return container;
  }

  _buildActionBar(actionRect, item, state, coins, achievements, mode) {
    const compact = mode !== 'desktop';
    const isPortrait = mode === 'portrait';
    const accent = typeof item?.accentColor === 'number' ? item.accentColor : COLORS.amber;

    const barGfx = this.add.graphics();
    drawPanel(
      barGfx,
      actionRect.x,
      actionRect.y,
      actionRect.w,
      actionRect.h,
      state === 'equipped' ? COLORS.green : accent,
      8,
      0x10141b,
      0.96,
      0.85,
      1.5
    );
    this.content.add(barGfx);

    if (!item) return;

    const padX = compact ? 12 : 16;
    const btnW = isPortrait ? actionRect.w - padX * 2 : mode === 'short-landscape' ? 148 : 196;
    const btnH = isPortrait ? 38 : mode === 'short-landscape' ? 42 : 48;
    const btnX = isPortrait
      ? actionRect.x + actionRect.w / 2
      : actionRect.x + actionRect.w - padX - btnW / 2;
    const btnY = isPortrait
      ? actionRect.y + actionRect.h - btnH / 2 - 10
      : actionRect.y + actionRect.h / 2;

    const textMaxW = isPortrait
      ? actionRect.w - padX * 2
      : Math.max(120, actionRect.w - padX * 2 - btnW - 14);
    const infoX = actionRect.x + padX;
    const infoTop = actionRect.y + (mode === 'short-landscape' ? 8 : 11);

    // Item name + accent color swatch dot
    const swatchGfx = this.add.graphics();
    const dotSize = compact ? 10 : 12;
    swatchGfx.fillStyle(typeof item.previewColor === 'number' ? item.previewColor : 0x5d6a4c, 1);
    swatchGfx.fillRoundedRect(infoX, infoTop + 3, dotSize, dotSize, 3);
    swatchGfx.lineStyle(1.5, accent, 0.95);
    swatchGfx.strokeRoundedRect(infoX, infoTop + 3, dotSize, dotSize, 3);
    this.content.add(swatchGfx);

    const titleText = this.add.text(
      infoX + dotSize + 7,
      infoTop,
      item.name,
      {
        fontFamily: FONTS.display,
        fontSize: mode === 'short-landscape' ? '13px' : compact ? '14px' : '18px',
        fontStyle: 'bold',
        color: state === 'equipped' ? COLORS.greenHex : COLORS.boneHex,
        letterSpacing: 1
      }
    ).setOrigin(0, 0);
    if (titleText.width > textMaxW - dotSize - 10) {
      titleText.setScale(Math.max(0.75, (textMaxW - dotSize - 10) / titleText.width));
    }
    this.content.add(titleText);

    const descY = infoTop + (mode === 'short-landscape' ? 18 : compact ? 19 : 25);
    const reqY = isPortrait
      ? btnY - btnH / 2 - 12
      : actionRect.y + actionRect.h - (mode === 'short-landscape' ? 13 : 17);
    const maxDescH = Math.max(14, reqY - 10 - descY);

    const descBody = item.category === 'characters'
      ? (() => {
        const ab = getCharacterAbility(item.id);
        const hintPrefix = getAbilityHintPrefix(isTouchDevice());
        return `P: ${ab.passive.name} (${ab.passive.summary})\n${hintPrefix} ${ab.active.name} [${Math.round(ab.active.cooldownMs / 1000)}s] — ${ab.active.summary}`;
      })()
      : (item.description || 'Cosmetic visual gear only.');

    const descText = this.add.text(
      infoX,
      descY,
      descBody,
      {
        fontFamily: FONTS.body,
        fontSize: mode === 'short-landscape' ? '10px' : compact ? '11px' : '12px',
        color: '#E2E8F0',
        lineSpacing: mode === 'short-landscape' ? 2 : 3,
        wordWrap: { width: textMaxW, useAdvancedWrap: true }
      }
    ).setOrigin(0, 0);
    if (descText.height > maxDescH) {
      descText.setScale(Math.max(0.68, maxDescH / descText.height));
    }
    this.content.add(descText);

    const reqStr = this._getUnlockText(item, state, achievements);
    const reqColor = state === 'equipped'
      ? COLORS.greenHex
      : state === 'owned'
        ? COLORS.cyanHex
        : state === 'available'
          ? COLORS.goldHex
          : safeHex(accent, COLORS.amberHex);

    const reqText = this.add.text(infoX, reqY, reqStr, {
      fontFamily: FONTS.display,
      fontSize: mode === 'short-landscape' ? '10px' : compact ? '10px' : '11px',
      fontStyle: 'bold',
      color: reqColor,
      letterSpacing: 0.6
    }).setOrigin(0, 0.5);
    if (reqText.width > textMaxW) {
      reqText.setScale(Math.max(0.72, textMaxW / reqText.width));
    }
    this.content.add(reqText);

    // Primary Action Button
    let btnLabel = 'LOCKED';
    let btnVariant = 'ghost';
    let btnDisabled = true;
    let btnOnClick = null;

    if (state === 'equipped') {
      btnLabel = 'EQUIPPED';
      btnVariant = 'success';
      btnDisabled = true;
    } else if (state === 'owned') {
      btnLabel = 'EQUIP';
      btnVariant = 'amber';
      btnDisabled = false;
      btnOnClick = () => this._handleEquip(this.activeCategory, item);
    } else if (state === 'available') {
      btnLabel = `BUY — ${formatNumber(item.cost)} C`;
      btnVariant = 'primary';
      btnDisabled = false;
      btnOnClick = () => this._handlePurchase(this.activeCategory, item);
    } else if (item.cost > 0) {
      const deficit = Math.max(0, item.cost - coins);
      btnLabel = deficit > 0 ? `NEED ${formatNumber(item.cost)} C` : 'LOCKED';
      btnVariant = 'ghost';
      btnDisabled = true;
    }

    const actionBtn = createButton(this, {
      x: btnX,
      y: btnY,
      width: btnW,
      height: btnH,
      label: btnLabel,
      variant: btnVariant,
      disabled: btnDisabled,
      fontSize: mode === 'short-landscape' ? 13 : compact ? 13 : 15,
      radius: 7,
      sound: null, // Action handlers emit explicit click / coin SFX
      onClick: btnOnClick
    });
    this.content.add(actionBtn);
  }
}

export default SurvivorCustomizationScene;
