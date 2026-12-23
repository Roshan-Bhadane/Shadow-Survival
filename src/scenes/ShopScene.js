import { COLORS, FONTS, PLAYER_UPGRADES, WEAPON_UPGRADE_STATS, WEAPONS } from '../config.js';
import {
  computeWeaponStats,
  getPlayerBonusStats,
  getPlayerUpgradeCost,
  getWeaponUpgradeCost
} from '../systems/UpgradeSystem.js';
import {
  createButton,
  createIconButton,
  drawHorrorBackdrop,
  drawPanel,
  formatNumber,
  hasTexture,
  playSfx,
  showToast
} from '../ui/MenuUI.js';
import { computeArmoryLayout, readSafeAreaInsets } from '../utils/mobileLayout.js';

export class ShopScene extends Phaser.Scene {
  constructor() {
    super('ShopScene');
    this.selectedWeaponId = 'pistol';
    this.backdrop = null;
    this.content = null;
    this.scrollContainer = null;
    this._maskGfx = null;
    this.scrollY = 0;
    this.maxScroll = 0;
    this.listBaseY = 0;
    this._dragCleanups = [];
  }

  create() {
    this.saveManager = this.registry.get('saveManager');
    this.achievementManager = this.registry.get('achievementManager');
    const data = this.saveManager?.getData?.();
    this.selectedWeaponId = data?.selectedWeapon || 'pistol';
    this.scrollY = 0;

    this._buildUI();

    this._onResize = () => this._buildUI();
    this.scale.on('resize', this._onResize);

    this._onWheel = (_pointer, _objs, _dx, dy) => {
      if (this.maxScroll <= 0 || !this.scrollContainer) return;
      this.scrollY = Phaser.Math.Clamp(this.scrollY + dy * 0.65, 0, this.maxScroll);
      this.scrollContainer.y = this.listBaseY - this.scrollY;
    };
    this.input.on('wheel', this._onWheel);

    this.events.once('shutdown', () => {
      this._clearDragListeners();
      this._clearMask();
      this.scale.off('resize', this._onResize);
      this.input.off('wheel', this._onWheel);
      if (this.backdrop) {
        this.backdrop.destroy();
        this.backdrop = null;
      }
      if (this.content) {
        this.content.destroy(true);
        this.content = null;
      }
      this.scrollContainer = null;
    });
  }

  _clearDragListeners() {
    for (const fn of this._dragCleanups) fn();
    this._dragCleanups = [];
  }

  _clearMask() {
    if (this.scrollContainer && typeof this.scrollContainer.clearMask === 'function') {
      this.scrollContainer.clearMask(true);
    }
    if (this._maskGfx) {
      this._maskGfx.destroy();
      this._maskGfx = null;
    }
  }

  _playBuySfx() {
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

  _checkAchievements() {
    if (!this.achievementManager) return;
    const unlocked = this.achievementManager.evaluate();
    if (unlocked.length > 0) {
      const names = unlocked.map((a) => a.title).join(', ');
      showToast(this, `AWARD UNLOCKED: ${names}`, COLORS.goldHex, 112);
    }
  }

  _buildUI() {
    this._clearDragListeners();
    this._clearMask();
    this.scrollContainer = null;
    if (this.backdrop) {
      this.backdrop.destroy();
      this.backdrop = null;
    }
    if (this.content) {
      this.content.destroy(true);
      this.content = null;
    }

    const width = this.scale.width;
    const height = this.scale.height;
    const safeArea = readSafeAreaInsets();
    const layout = computeArmoryLayout(width, height, safeArea);
    const isSplit = layout.mode === 'landscape-split';
    const isDesktop = layout.mode === 'desktop';

    const data = this.saveManager ? this.saveManager.getData() : {
      coins: 0,
      selectedWeapon: 'pistol',
      unlockedWeapons: ['pistol'],
      weaponUpgrades: {},
      playerUpgrades: {}
    };

    const weaponDef = WEAPONS.find((w) => w.id === this.selectedWeaponId) || WEAPONS[0];
    const isUnlocked = data.unlockedWeapons.includes(weaponDef.id);
    const isEquipped = data.selectedWeapon === weaponDef.id;
    const wUpgrades = data.weaponUpgrades?.[weaponDef.id] || {};
    const pUpgrades = data.playerUpgrades || {};
    const effStats = computeWeaponStats(weaponDef, wUpgrades, pUpgrades);
    const playerBonus = getPlayerBonusStats(pUpgrades);

    this.backdrop = drawHorrorBackdrop(this, width, height, {
      accentColor: COLORS.amber,
      secondaryColor: COLORS.blood
    });

    this.content = this.add.container(0, 0);

    // Header (shared across all modes, respecting safe-area insets)
    this._buildHeader(width, layout, data.coins);

    if (isSplit) {
      this.maxScroll = 0;
      this.scrollY = 0;
      this.listBaseY = layout.bodyArea.y;
      this._buildLandscapeSplit(layout, data, weaponDef, effStats, wUpgrades, pUpgrades, playerBonus, isUnlocked, isEquipped);
      return;
    }

    // Classic horizontal weapon tabs (desktop & portrait) — full shortName, zero slice truncation
    const compactTabs = layout.mode === 'portrait' && width < 600;
    layout.weaponList.rows.forEach((rect, i) => {
      const w = WEAPONS[i];
      if (!w) return;
      const owned = data.unlockedWeapons.includes(w.id);
      const selected = w.id === this.selectedWeaponId;
      const tab = createButton(this, {
        x: rect.x + rect.w / 2,
        y: rect.y + rect.h / 2,
        width: rect.w,
        height: rect.h,
        label: w.shortName,
        variant: selected ? 'amber' : owned ? 'secondary' : 'ghost',
        selected,
        fontSize: compactTabs ? 10 : 14,
        paddingX: compactTabs ? 4 : 10,
        radius: 6,
        onClick: () => {
          this.selectedWeaponId = w.id;
          this.scrollY = 0;
          this._buildUI();
        }
      });
      this.content.add(tab);
    });

    // Scrollable body area (desktop & portrait)
    const bodyTop = layout.bodyArea.y;
    const bodyH = layout.bodyArea.h;
    this.listBaseY = bodyTop;

    this.scrollContainer = this.add.container(0, bodyTop);
    const maskGfx = this.make.graphics({ add: false });
    maskGfx.fillRect(0, bodyTop, width, bodyH);
    this._maskGfx = maskGfx;
    this.scrollContainer.setMask(maskGfx.createGeometryMask());

    const sp = layout.showcasePanel;
    const up = layout.upgradesPanel;
    const sv = layout.survivorPanel;

    this._drawWeaponShowcase(sp.x, sp.y - bodyTop, sp.w, weaponDef, effStats, isUnlocked, isEquipped, data.coins);
    this._drawWeaponUpgrades(up.x, up.y - bodyTop, up.w, weaponDef, wUpgrades, isUnlocked, data.coins);
    this._drawSurvivorUpgrades(sv.x, sv.y - bodyTop, sv.w, pUpgrades, playerBonus, data.coins);

    this.maxScroll = Math.max(0, layout.totalContentH - bodyH + (isDesktop ? 8 : 16));
    this.scrollY = Phaser.Math.Clamp(this.scrollY, 0, this.maxScroll);
    this.scrollContainer.y = bodyTop - this.scrollY;
    this.content.add(this.scrollContainer);

    if (this.maxScroll > 0) {
      let dragging = false;
      let startY = 0;
      let startScroll = 0;
      const onDown = (p) => {
        if (p.y > bodyTop) {
          dragging = true;
          startY = p.y;
          startScroll = this.scrollY;
        }
      };
      const onMove = (p) => {
        if (!dragging || !p.isDown) return;
        const delta = startY - p.y;
        if (Math.abs(delta) > 8) {
          this.scrollY = Phaser.Math.Clamp(startScroll + delta, 0, this.maxScroll);
          this.scrollContainer.y = bodyTop - this.scrollY;
        }
      };
      const onUp = () => {
        dragging = false;
      };
      this.input.on('pointerdown', onDown);
      this.input.on('pointermove', onMove);
      this.input.on('pointerup', onUp);
      this._dragCleanups.push(() => {
        this.input.off('pointerdown', onDown);
        this.input.off('pointermove', onMove);
        this.input.off('pointerup', onUp);
      });
    }
  }

  _buildHeader(width, layout, coins) {
    const hdr = layout.header;
    const isSplit = layout.mode === 'landscape-split';
    const isDesktop = layout.mode === 'desktop';
    const headerBottom = hdr.y + hdr.h;

    const headerGfx = this.add.graphics();
    headerGfx.fillStyle(0x0b0d12, 0.94);
    headerGfx.fillRect(0, 0, width, headerBottom);
    headerGfx.fillStyle(COLORS.amber, 0.5);
    headerGfx.fillRect(0, headerBottom - 2, width, 2);
    this.content.add(headerGfx);

    const bb = hdr.backBtn;
    const backBtn = createIconButton(this, {
      x: bb.x + bb.w / 2,
      y: bb.y + bb.h / 2,
      size: bb.w,
      icon: 'icon_arrow_left',
      glyph: '<',
      onClick: () => this.scene.start('MainMenuScene')
    });
    this.content.add(backBtn);

    const titleText = isDesktop ? 'ARMORY & UPGRADES' : 'ARMORY';
    const title = this.add.text(hdr.titleX, hdr.titleY, titleText, {
      fontFamily: FONTS.display,
      fontSize: isDesktop ? '26px' : (isSplit ? '18px' : '20px'),
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: isDesktop ? 3 : 1.5
    }).setOrigin(isDesktop ? 0.5 : 0, 0.5);
    this.content.add(title);

    // Survivor Customization entry button (clearly separate from weapons/upgrades)
    const sn = hdr.survivorNavBtn;
    const survivorNavBtn = createButton(this, {
      x: sn.x + sn.w / 2,
      y: sn.y + sn.h / 2,
      width: sn.w,
      height: sn.h,
      label: 'SURVIVOR',
      icon: hasTexture(this, 'icon_survivor') ? 'icon_survivor' : null,
      iconSize: 15,
      paddingX: isSplit ? 6 : 10,
      variant: 'amber',
      fontSize: isSplit ? 11 : 12,
      radius: 7,
      onClick: () => this.scene.start('SurvivorCustomizationScene', { returnTo: 'ShopScene' })
    });
    this.content.add(survivorNavBtn);

    // Coin pill top-right
    const cp = hdr.coinPill;
    const coinGfx = this.add.graphics();
    drawPanel(coinGfx, cp.x, cp.y, cp.w, cp.h, COLORS.gold, 8, 0x1e190b, 0.95, 0.9, 1.5);
    this.content.add(coinGfx);

    const hasCoinIcon = hasTexture(this, 'pickup_coin');
    if (hasCoinIcon) {
      const iconSz = Math.min(18, cp.h - 10);
      const cIcon = this.add.image(cp.x + 14, cp.y + cp.h / 2, 'pickup_coin').setDisplaySize(iconSz, iconSz);
      this.content.add(cIcon);
    }
    const coinVal = this.add.text(cp.x + cp.w / 2 + (hasCoinIcon ? 8 : 0), cp.y + cp.h / 2, formatNumber(coins), {
      fontFamily: FONTS.display,
      fontSize: isSplit ? '14px' : '17px',
      fontStyle: 'bold',
      color: COLORS.goldHex
    }).setOrigin(0.5);
    const maxCoinTextW = cp.w - (hasCoinIcon ? 30 : 12);
    if (coinVal.width > maxCoinTextW && maxCoinTextW > 20) {
      coinVal.setScale(maxCoinTextW / coinVal.width);
    }
    this.content.add(coinVal);
  }

  _buildLandscapeSplit(layout, data, weaponDef, effStats, wUpgrades, pUpgrades, playerBonus, isUnlocked, isEquipped) {
    // 1. Left Column — Vertical 5-weapon list (full names, NO truncation)
    const wl = layout.weaponList;
    const wlPanel = this.add.container(wl.x, wl.y);
    const wlBg = this.add.graphics();
    drawPanel(wlBg, 0, 0, wl.w, wl.h, COLORS.steel, 8, 0x111419, 0.94, 0.72, 1.4);
    wlPanel.add(wlBg);

    const wlTitle = this.add.text(10, wl.headerH / 2, 'WEAPONS (5)', {
      fontFamily: FONTS.display,
      fontSize: wl.headerH >= 20 ? '11px' : '10px',
      fontStyle: 'bold',
      color: COLORS.amberHex,
      letterSpacing: 1.2
    }).setOrigin(0, 0.5);
    wlPanel.add(wlTitle);

    WEAPONS.forEach((w, idx) => {
      const row = wl.rows[idx];
      if (!row) return;
      const rx = row.x - wl.x;
      const ry = row.y - wl.y;
      const owned = data.unlockedWeapons.includes(w.id);
      const equipped = data.selectedWeapon === w.id;
      const selected = w.id === this.selectedWeaponId;

      const rowContainer = this.add.container(rx, ry);
      const rowBg = this.add.graphics();
      rowContainer.add(rowBg);

      const renderRowBg = (hovered = false, pressed = false) => {
        const fill = pressed
          ? 0x221b10
          : selected
            ? 0x261f12
            : hovered
              ? 0x1d2330
              : owned
                ? 0x141821
                : 0x0f1218;
        const border = selected
          ? COLORS.amber
          : hovered
            ? COLORS.bone
            : owned
              ? 0x495057
              : 0x2e343d;
        const bw = selected ? 1.8 : 1;
        drawPanel(rowBg, 0, 0, row.w, row.h, border, 5, fill, 0.95, selected ? 0.96 : 0.72, bw);

        // Crisp status accent bar on left edge
        const stripeCol = selected ? COLORS.amber : equipped ? COLORS.amber : owned ? COLORS.green : COLORS.danger;
        rowBg.fillStyle(stripeCol, selected || equipped ? 0.95 : owned ? 0.72 : 0.45);
        rowBg.fillRoundedRect(2, 3, 3, Math.max(8, row.h - 6), 1.5);
      };
      renderRowBg(false, false);

      const badgeLabel = equipped ? 'EQUIPPED' : owned ? 'OWNED' : 'LOCKED';
      const badgeColor = equipped ? COLORS.amberHex : owned ? COLORS.greenHex : COLORS.dangerHex;
      const badgeTxt = this.add.text(row.w - 6, row.h / 2, badgeLabel, {
        fontFamily: FONTS.display,
        fontSize: row.h >= 30 ? '9px' : '8px',
        fontStyle: 'bold',
        color: badgeColor,
        letterSpacing: 0.6
      }).setOrigin(1, 0.5);
      rowContainer.add(badgeTxt);

      const nameTxt = this.add.text(10, row.h / 2, w.name, {
        fontFamily: FONTS.display,
        fontSize: row.h >= 30 ? '12px' : '11px',
        fontStyle: 'bold',
        color: selected ? '#fff4e0' : owned ? COLORS.boneHex : '#8e96a0',
        letterSpacing: 0.6
      }).setOrigin(0, 0.5);
      const maxNameW = Math.max(60, row.w - badgeTxt.width - 22);
      if (nameTxt.width > maxNameW) {
        nameTxt.setScale(maxNameW / nameTxt.width);
      }
      rowContainer.add(nameTxt);

      const hit = this.add.zone(row.w / 2, row.h / 2, row.w, row.h).setInteractive({ useHandCursor: true });
      let pressed = false;
      hit.on('pointerover', () => renderRowBg(true, false));
      hit.on('pointerout', () => {
        pressed = false;
        renderRowBg(false, false);
      });
      hit.on('pointerdown', () => {
        pressed = true;
        renderRowBg(true, true);
      });
      hit.on('pointerup', () => {
        const wasPressed = pressed;
        pressed = false;
        renderRowBg(true, false);
        if (wasPressed) {
          playSfx(this, 'button_click');
          this.selectedWeaponId = w.id;
          this._buildUI();
        }
      });
      rowContainer.add(hit);
      wlPanel.add(rowContainer);
    });
    this.content.add(wlPanel);

    // 2. Left Column Bottom — Compact Survivor Upgrades
    const sv = layout.survivorPanel;
    const svPanel = this.add.container(sv.x, sv.y);
    const svBg = this.add.graphics();
    drawPanel(svBg, 0, 0, sv.w, sv.h, COLORS.olive, 8, 0x111419, 0.94, 0.78, 1.4);
    svPanel.add(svBg);

    const svTitle = this.add.text(10, sv.headerH / 2, 'SURVIVOR', {
      fontFamily: FONTS.display,
      fontSize: sv.headerH >= 20 ? '11px' : '10px',
      fontStyle: 'bold',
      color: COLORS.oliveHex,
      letterSpacing: 1.2
    }).setOrigin(0, 0.5);
    svPanel.add(svTitle);

    const hpBadge = this.add.text(sv.w - 8, sv.headerH / 2, `HP ${playerBonus.maxHealth}`, {
      fontFamily: FONTS.body,
      fontSize: '9px',
      fontStyle: 'bold',
      color: COLORS.boneHex
    }).setOrigin(1, 0.5);
    svPanel.add(hpBadge);

    PLAYER_UPGRADES.forEach((upg, idx) => {
      const row = sv.rows[idx];
      if (!row) return;
      const rx = row.x - sv.x;
      const ry = row.y - sv.y;
      const lvl = pUpgrades[upg.id] || 0;
      const cost = getPlayerUpgradeCost(upg.id, lvl);
      const isMax = cost === null;
      const canBuy = !isMax && data.coins >= cost;

      const rowGfx = this.add.graphics();
      drawPanel(rowGfx, rx, ry, row.w, row.h, isMax ? COLORS.green : 0x3b4048, 5, 0x0b0e13, 0.92, 0.65, 1);
      svPanel.add(rowGfx);

      const buyW = 58;
      const buyH = Math.min(28, Math.max(18, row.h - 6));
      const textAvailW = Math.max(60, row.w - buyW - 16);

      const lbl = this.add.text(rx + 6, ry + Math.round(row.h * 0.34), upg.label, {
        fontFamily: FONTS.display,
        fontSize: row.h >= 30 ? '10px' : '9px',
        fontStyle: 'bold',
        color: COLORS.boneHex
      }).setOrigin(0, 0.5);
      if (lbl.width > textAvailW) {
        lbl.setScale(textAvailW / lbl.width);
      }
      svPanel.add(lbl);

      const pipGap = 3;
      const pipW = Math.max(10, Math.min(18, Math.floor((textAvailW - pipGap * (upg.maxLevel - 1)) / upg.maxLevel)));
      const pipH = row.h >= 30 ? 5 : 4;
      const pipY = ry + row.h - pipH - (row.h >= 30 ? 5 : 4);
      const pipGfx = this.add.graphics();
      for (let p = 0; p < upg.maxLevel; p++) {
        pipGfx.fillStyle(p < lvl ? COLORS.green : 0x252a33, 1);
        pipGfx.fillRoundedRect(rx + 6 + p * (pipW + pipGap), pipY, pipW, pipH, 1.5);
      }
      svPanel.add(pipGfx);

      const buyBtn = createButton(this, {
        x: rx + row.w - 4 - buyW / 2,
        y: ry + row.h / 2,
        width: buyW,
        height: buyH,
        label: isMax ? 'MAX' : `${cost} C`,
        variant: isMax ? 'success' : canBuy ? 'success' : 'ghost',
        disabled: !canBuy,
        fontSize: 10,
        paddingX: 4,
        radius: 4,
        onClick: () => {
          if (this.saveManager && this.saveManager.upgradePlayer(upg.id)) {
            this._playBuySfx();
            showToast(this, `${upg.label} -> LVL ${lvl + 1}`, COLORS.greenHex);
            this._buildUI();
          }
        }
      });
      svPanel.add(buyBtn);
    });
    this.content.add(svPanel);

    // 3. Right Column Top — Compact Horizontal Weapon Showcase
    const sp = layout.showcasePanel;
    const spPanel = this.add.container(sp.x, sp.y);
    const spBg = this.add.graphics();
    drawPanel(
      spBg,
      0,
      0,
      sp.w,
      sp.h,
      isEquipped ? COLORS.amber : isUnlocked ? COLORS.steel : 0x495057,
      8,
      0x111419,
      0.94,
      0.85,
      1.6
    );
    spPanel.add(spBg);

    // Preview box (left)
    const pb = sp.previewBox;
    const pbx = pb.x - sp.x;
    const pby = pb.y - sp.y;
    const pbGfx = this.add.graphics();
    drawPanel(pbGfx, pbx, pby, pb.w, pb.h, 0x3b4048, 6, 0x0a0c10, 0.94, 0.65, 1);
    spPanel.add(pbGfx);

    if (hasTexture(this, weaponDef.texture)) {
      const img = this.add.image(pbx + pb.w / 2, pby + pb.h / 2, weaponDef.texture);
      const maxW = pb.w - 14;
      const maxH = pb.h - 14;
      const scale = Math.min(maxW / Math.max(img.width, 1), maxH / Math.max(img.height, 1));
      img.setScale(scale);
      img.setAlpha(isUnlocked ? 1 : 0.62);
      spPanel.add(img);
    }

    // Info column (center)
    const info = sp.infoRect;
    const ix = info.x - sp.x;
    const iy = info.y - sp.y;

    const statusLabel = isEquipped ? 'EQUIPPED' : isUnlocked ? 'OWNED' : 'LOCKED';
    const statusColor = isEquipped ? COLORS.amberHex : isUnlocked ? COLORS.greenHex : COLORS.dangerHex;
    const badgeTxt = this.add.text(ix + info.w, iy + 2, statusLabel, {
      fontFamily: FONTS.display,
      fontSize: '10px',
      fontStyle: 'bold',
      color: statusColor,
      letterSpacing: 0.8
    }).setOrigin(1, 0);
    spPanel.add(badgeTxt);

    const nameTxt = this.add.text(ix, iy, weaponDef.name, {
      fontFamily: FONTS.display,
      fontSize: sp.h >= 116 ? '18px' : '16px',
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: 1
    }).setOrigin(0, 0);
    const maxTitleW = Math.max(60, info.w - badgeTxt.width - 8);
    if (nameTxt.width > maxTitleW) {
      nameTxt.setScale(maxTitleW / nameTxt.width);
    }
    spPanel.add(nameTxt);

    const descY = iy + Math.round(nameTxt.displayHeight) + 3;
    const descTxt = this.add.text(ix, descY, weaponDef.description, {
      fontFamily: FONTS.body,
      fontSize: sp.h >= 116 ? '11px' : '10px',
      color: '#ced4da',
      wordWrap: { width: info.w }
    }).setOrigin(0, 0);
    const statsReserve = 20;
    const maxDescH = Math.max(18, info.h - (descY - iy) - statsReserve);
    if (descTxt.height > maxDescH) {
      descTxt.setScale(Math.max(0.75, maxDescH / descTxt.height));
    }
    spPanel.add(descTxt);

    const dmgLabel = effStats.pellets > 1 ? `${effStats.damage}x${effStats.pellets}` : String(effStats.damage);
    const rpm = Math.round(60000 / Math.max(1, effStats.fireRateMs));
    const statLine = `DMG ${dmgLabel}  •  RPM ${rpm}  •  MAG ${effStats.magSize}  •  RLD ${(effStats.reloadMs / 1000).toFixed(2)}s`;
    const statTxt = this.add.text(ix, iy + info.h - 2, statLine, {
      fontFamily: FONTS.display,
      fontSize: sp.h >= 116 ? '11px' : '10px',
      fontStyle: 'bold',
      color: COLORS.amberHex,
      letterSpacing: 0.4
    }).setOrigin(0, 1);
    if (statTxt.width > info.w) {
      statTxt.setScale(info.w / statTxt.width);
    }
    spPanel.add(statTxt);

    // Action button (right)
    const ab = sp.actionBtn;
    const canAfford = data.coins >= weaponDef.unlockCost;
    const btnLabel = isEquipped
      ? 'EQUIPPED'
      : isUnlocked
        ? 'EQUIP'
        : 'UNLOCK';
    const btnSub = !isUnlocked ? `${formatNumber(weaponDef.unlockCost)} COINS` : (isEquipped ? 'ACTIVE' : 'READY');
    const btnVariant = isEquipped ? 'success' : isUnlocked ? 'amber' : canAfford ? 'primary' : 'ghost';

    const actionBtn = createButton(this, {
      x: ab.x - sp.x + ab.w / 2,
      y: ab.y - sp.y + ab.h / 2,
      width: ab.w,
      height: ab.h,
      label: btnLabel,
      sublabel: btnSub,
      icon: isEquipped ? 'icon_check' : isUnlocked ? 'icon_gun' : 'pickup_coin',
      iconSize: 16,
      paddingX: 8,
      variant: btnVariant,
      disabled: isEquipped || (!isUnlocked && !canAfford),
      fontSize: 13,
      subFontSize: 9,
      radius: 6,
      onClick: () => {
        if (!this.saveManager) return;
        if (isUnlocked) {
          this.saveManager.selectWeapon(weaponDef.id);
          playSfx(this, 'button_click');
          showToast(this, `${weaponDef.name} EQUIPPED`, COLORS.amberHex);
        } else if (this.saveManager.unlockWeapon(weaponDef.id)) {
          this.saveManager.selectWeapon(weaponDef.id);
          this._playBuySfx();
          showToast(this, `${weaponDef.name} UNLOCKED!`, COLORS.greenHex);
          this._checkAchievements();
        }
        this._buildUI();
      }
    });
    spPanel.add(actionBtn);
    this.content.add(spPanel);

    // 4. Right Column Bottom — 2-column × 3-row compact Weapon Upgrades grid
    const up = layout.upgradesPanel;
    const upPanel = this.add.container(up.x, up.y);
    const upBg = this.add.graphics();
    drawPanel(upBg, 0, 0, up.w, up.h, COLORS.steel, 8, 0x111419, 0.94, 0.72, 1.4);
    upPanel.add(upBg);

    const upHeading = this.add.text(10, up.headerH / 2, `${weaponDef.shortName} UPGRADES`, {
      fontFamily: FONTS.display,
      fontSize: up.headerH >= 24 ? '13px' : '11px',
      fontStyle: 'bold',
      color: COLORS.amberHex,
      letterSpacing: 1.2
    }).setOrigin(0, 0.5);
    upPanel.add(upHeading);

    if (!isUnlocked) {
      const lockBadge = this.add.text(up.w - 10, up.headerH / 2, 'UNLOCK WEAPON TO UPGRADE', {
        fontFamily: FONTS.body,
        fontSize: '9px',
        fontStyle: 'bold',
        color: COLORS.dangerHex,
        letterSpacing: 0.4
      }).setOrigin(1, 0.5);
      upPanel.add(lockBadge);
    }

    let totalLevel = 0;
    let totalMax = 0;

    WEAPON_UPGRADE_STATS.forEach((stat, idx) => {
      const card = layout.upgradeCards[idx];
      if (!card) return;
      const cx = card.x - up.x;
      const cy = card.y - up.y;
      const lvl = wUpgrades[stat.id] || 0;
      totalLevel += lvl;
      totalMax += stat.maxLevel;

      const cost = getWeaponUpgradeCost(stat.id, lvl);
      const isMax = cost === null;
      const canBuy = isUnlocked && !isMax && data.coins >= cost;

      const cardGfx = this.add.graphics();
      drawPanel(
        cardGfx,
        cx,
        cy,
        card.w,
        card.h,
        isMax ? COLORS.green : isUnlocked ? 0x3b4048 : 0x2e343d,
        6,
        0x0b0e13,
        0.93,
        isMax ? 0.85 : 0.65,
        1
      );
      upPanel.add(cardGfx);

      const buyW = Math.min(82, Math.max(58, Math.round(card.w * 0.30)));
      const buyH = Math.min(34, Math.max(22, card.h - 10));
      const textZoneW = Math.max(60, card.w - buyW - 18);

      const statLbl = this.add.text(cx + 8, cy + Math.round(card.h * 0.33), stat.label, {
        fontFamily: FONTS.display,
        fontSize: card.h >= 48 ? '13px' : '11px',
        fontStyle: 'bold',
        color: isUnlocked ? COLORS.boneHex : '#7b828a',
        letterSpacing: 0.7
      }).setOrigin(0, 0.5);

      const lvlLabel = isMax ? 'MAX' : `L${lvl}/${stat.maxLevel}`;
      const lvlTxt = this.add.text(cx + 8 + textZoneW, cy + Math.round(card.h * 0.33), lvlLabel, {
        fontFamily: FONTS.body,
        fontSize: card.h >= 48 ? '10px' : '9px',
        fontStyle: 'bold',
        color: isMax ? COLORS.greenHex : isUnlocked ? COLORS.amberHex : '#5c6370'
      }).setOrigin(1, 0.5);

      const maxStatLblW = Math.max(36, textZoneW - lvlTxt.width - 6);
      if (statLbl.width > maxStatLblW) {
        statLbl.setScale(maxStatLblW / statLbl.width);
      }
      upPanel.add([statLbl, lvlTxt]);

      // Progress pips
      const pipGap = 3;
      const pipW = Math.max(8, Math.min(24, Math.floor((textZoneW - pipGap * (stat.maxLevel - 1)) / stat.maxLevel)));
      const pipH = card.h >= 48 ? 6 : 4;
      const pipY = cy + card.h - pipH - (card.h >= 48 ? 9 : 6);
      const pipGfx = this.add.graphics();
      for (let p = 0; p < stat.maxLevel; p++) {
        const px = cx + 8 + p * (pipW + pipGap);
        pipGfx.fillStyle(p < lvl ? (isMax ? COLORS.green : COLORS.amber) : 0x252a33, 1);
        pipGfx.fillRoundedRect(px, pipY, pipW, pipH, 1.5);
        pipGfx.lineStyle(1, p < lvl ? (isMax ? 0x69db7c : 0xffd43b) : 0x3b4048, 0.75);
        pipGfx.strokeRoundedRect(px, pipY, pipW, pipH, 1.5);
      }
      upPanel.add(pipGfx);

      const buyBtn = createButton(this, {
        x: cx + card.w - 6 - buyW / 2,
        y: cy + card.h / 2,
        width: buyW,
        height: buyH,
        label: isMax ? 'MAXED' : `${cost} C`,
        variant: isMax ? 'success' : canBuy ? 'amber' : 'ghost',
        disabled: !canBuy,
        fontSize: card.h >= 48 ? 12 : 10,
        paddingX: 4,
        radius: 5,
        onClick: () => {
          if (this.saveManager && this.saveManager.upgradeWeapon(weaponDef.id, stat.id)) {
            this._playBuySfx();
            showToast(this, `${weaponDef.shortName} ${stat.label} LVL ${lvl + 1}`, COLORS.greenHex);
            this._buildUI();
          }
        }
      });
      upPanel.add(buyBtn);
    });

    // Subtle 6th summary slot to complete the 2x3 symmetry
    const sum = up.summaryCard;
    if (sum) {
      const sx = sum.x - up.x;
      const sy = sum.y - up.y;
      const sumGfx = this.add.graphics();
      drawPanel(sumGfx, sx, sy, sum.w, sum.h, 0x343a40, 6, 0x0d1016, 0.78, 0.55, 1);
      upPanel.add(sumGfx);

      const sumTitle = this.add.text(sx + 10, sy + Math.round(sum.h * 0.34), `TIER  ${totalLevel} / ${totalMax}`, {
        fontFamily: FONTS.display,
        fontSize: sum.h >= 48 ? '12px' : '10px',
        fontStyle: 'bold',
        color: totalLevel >= totalMax ? COLORS.greenHex : COLORS.amberHex,
        letterSpacing: 0.8
      }).setOrigin(0, 0.5);
      upPanel.add(sumTitle);

      const sumSubText = isUnlocked
        ? (isEquipped ? 'EQUIPPED FOR DEPLOY' : 'OWNED — READY TO EQUIP')
        : `UNLOCK COST: ${formatNumber(weaponDef.unlockCost)} C`;
      const sumSub = this.add.text(sx + 10, sy + Math.round(sum.h * 0.70), sumSubText, {
        fontFamily: FONTS.body,
        fontSize: sum.h >= 48 ? '10px' : '9px',
        fontStyle: 'bold',
        color: isUnlocked ? '#adb5bd' : COLORS.dangerHex
      }).setOrigin(0, 0.5);
      if (sumSub.width > sum.w - 18) {
        sumSub.setScale((sum.w - 18) / sumSub.width);
      }
      upPanel.add(sumSub);
    }

    this.content.add(upPanel);
  }

  _drawWeaponShowcase(x, y, w, weaponDef, effStats, isUnlocked, isEquipped, coins) {
    const h = 248;
    const panel = this.add.container(x, y);
    const bg = this.add.graphics();
    drawPanel(bg, 0, 0, w, h, isEquipped ? COLORS.amber : isUnlocked ? COLORS.steel : 0x495057, 10, 0x111419, 0.94, 0.82, 1.8);
    panel.add(bg);

    const nameTxt = this.add.text(18, 16, weaponDef.name, {
      fontFamily: FONTS.display,
      fontSize: '22px',
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: 1.5
    }).setOrigin(0, 0);
    panel.add(nameTxt);

    const badgeTxt = this.add.text(w - 18, 20, isEquipped ? 'EQUIPPED' : isUnlocked ? 'OWNED' : 'LOCKED', {
      fontFamily: FONTS.display,
      fontSize: '12px',
      fontStyle: 'bold',
      color: isEquipped ? COLORS.amberHex : isUnlocked ? COLORS.greenHex : COLORS.dangerHex,
      letterSpacing: 1
    }).setOrigin(1, 0);
    panel.add(badgeTxt);

    const boxY = 50;
    const boxH = 74;
    const boxGfx = this.add.graphics();
    drawPanel(boxGfx, 18, boxY, w - 36, boxH, 0x3b4048, 8, 0x0a0c10, 0.92, 0.65, 1);
    panel.add(boxGfx);

    if (hasTexture(this, weaponDef.texture)) {
      const img = this.add.image(w / 2, boxY + boxH / 2, weaponDef.texture);
      const maxW = Math.min(w - 90, 210);
      const maxH = boxH - 18;
      const scale = Math.min(maxW / Math.max(img.width, 1), maxH / Math.max(img.height, 1));
      img.setScale(scale);
      img.setAlpha(isUnlocked ? 1 : 0.65);
      panel.add(img);
    }

    const desc = this.add.text(18, boxY + boxH + 10, weaponDef.description, {
      fontFamily: FONTS.body,
      fontSize: '12px',
      color: '#ced4da',
      wordWrap: { width: w - 36 }
    }).setOrigin(0, 0);
    panel.add(desc);

    const statsY = boxY + boxH + 40;
    const dmgLabel = effStats.pellets > 1 ? `${effStats.damage}x${effStats.pellets}` : String(effStats.damage);
    const rpm = Math.round(60000 / Math.max(1, effStats.fireRateMs));
    const statLine = [
      `DMG ${dmgLabel}`,
      `RPM ${rpm}`,
      `MAG ${effStats.magSize}`,
      `RLD ${(effStats.reloadMs / 1000).toFixed(2)}s`
    ].join('  •  ');
    const statText = this.add.text(18, statsY, statLine, {
      fontFamily: FONTS.display,
      fontSize: '12px',
      fontStyle: 'bold',
      color: COLORS.amberHex,
      letterSpacing: 0.6
    }).setOrigin(0, 0);
    panel.add(statText);

    const canAfford = coins >= weaponDef.unlockCost;
    const btnLabel = isEquipped
      ? 'EQUIPPED'
      : isUnlocked
        ? 'EQUIP WEAPON'
        : `UNLOCK — ${formatNumber(weaponDef.unlockCost)} COINS`;
    const btnVariant = isEquipped ? 'success' : isUnlocked ? 'amber' : canAfford ? 'primary' : 'ghost';

    const actionBtn = createButton(this, {
      x: w / 2,
      y: h - 30,
      width: w - 36,
      height: 40,
      label: btnLabel,
      icon: isEquipped ? 'icon_check' : isUnlocked ? 'icon_gun' : 'pickup_coin',
      variant: btnVariant,
      disabled: isEquipped || (!isUnlocked && !canAfford),
      fontSize: 15,
      radius: 7,
      onClick: () => {
        if (!this.saveManager) return;
        if (isUnlocked) {
          this.saveManager.selectWeapon(weaponDef.id);
          playSfx(this, 'button_click');
          showToast(this, `${weaponDef.name} EQUIPPED`, COLORS.amberHex);
        } else if (this.saveManager.unlockWeapon(weaponDef.id)) {
          this.saveManager.selectWeapon(weaponDef.id);
          this._playBuySfx();
          showToast(this, `${weaponDef.name} UNLOCKED!`, COLORS.greenHex);
          this._checkAchievements();
        }
        this._buildUI();
      }
    });
    panel.add(actionBtn);

    this.scrollContainer.add(panel);
    return h;
  }

  _drawWeaponUpgrades(x, y, w, weaponDef, wUpgrades, isUnlocked, coins) {
    const rowH = 58;
    const rowGap = 8;
    const headerH = 40;
    const h = headerH + WEAPON_UPGRADE_STATS.length * (rowH + rowGap) + 10;

    const panel = this.add.container(x, y);
    const bg = this.add.graphics();
    drawPanel(bg, 0, 0, w, h, COLORS.steel, 10, 0x111419, 0.94, 0.72, 1.5);
    panel.add(bg);

    const heading = this.add.text(18, 12, `${weaponDef.shortName} UPGRADES`, {
      fontFamily: FONTS.display,
      fontSize: '16px',
      fontStyle: 'bold',
      color: COLORS.amberHex,
      letterSpacing: 1.5
    }).setOrigin(0, 0);
    panel.add(heading);

    if (!isUnlocked) {
      const lockNote = this.add.text(w - 18, 14, 'UNLOCK WEAPON TO UPGRADE', {
        fontFamily: FONTS.body,
        fontSize: '10px',
        fontStyle: 'bold',
        color: COLORS.dangerHex
      }).setOrigin(1, 0);
      panel.add(lockNote);
    }

    WEAPON_UPGRADE_STATS.forEach((stat, idx) => {
      const ry = headerH + idx * (rowH + rowGap);
      const lvl = wUpgrades[stat.id] || 0;
      const cost = getWeaponUpgradeCost(stat.id, lvl);
      const isMax = cost === null;
      const canBuy = isUnlocked && !isMax && coins >= cost;

      const rowGfx = this.add.graphics();
      drawPanel(rowGfx, 14, ry, w - 28, rowH, isMax ? COLORS.green : 0x3b4048, 7, 0x0b0e13, 0.92, 0.65, 1);
      panel.add(rowGfx);

      const lbl = this.add.text(26, ry + 13, stat.label, {
        fontFamily: FONTS.display,
        fontSize: '15px',
        fontStyle: 'bold',
        color: isUnlocked ? COLORS.boneHex : '#6c757d',
        letterSpacing: 1
      }).setOrigin(0, 0);
      panel.add(lbl);

      const pipW = Math.min(26, Math.max(14, Math.floor((w - 180) / stat.maxLevel) - 4));
      const pipGfx = this.add.graphics();
      for (let p = 0; p < stat.maxLevel; p++) {
        const px = 26 + p * (pipW + 5);
        const py = ry + 38;
        pipGfx.fillStyle(p < lvl ? COLORS.amber : 0x252a33, 1);
        pipGfx.fillRoundedRect(px, py, pipW, 8, 2);
        pipGfx.lineStyle(1, p < lvl ? 0xffd43b : 0x3b4048, 0.8);
        pipGfx.strokeRoundedRect(px, py, pipW, 8, 2);
      }
      panel.add(pipGfx);

      const buyW = w < 400 ? 104 : 118;
      const buyBtn = createButton(this, {
        x: w - 24 - buyW / 2,
        y: ry + rowH / 2,
        width: buyW,
        height: 36,
        label: isMax ? 'MAXED' : `${cost} C`,
        variant: isMax ? 'success' : canBuy ? 'amber' : 'ghost',
        disabled: !canBuy,
        fontSize: 13,
        radius: 6,
        onClick: () => {
          if (this.saveManager && this.saveManager.upgradeWeapon(weaponDef.id, stat.id)) {
            this._playBuySfx();
            showToast(this, `${weaponDef.shortName} ${stat.label} LVL ${lvl + 1}`, COLORS.greenHex);
            this._buildUI();
          }
        }
      });
      panel.add(buyBtn);
    });

    this.scrollContainer.add(panel);
    return h;
  }

  _drawSurvivorUpgrades(x, y, w, pUpgrades, playerBonus, coins) {
    const rowH = 52;
    const rowGap = 8;
    const headerH = 42;
    const h = headerH + PLAYER_UPGRADES.length * (rowH + rowGap) + 10;

    const panel = this.add.container(x, y);
    const bg = this.add.graphics();
    drawPanel(bg, 0, 0, w, h, COLORS.olive, 10, 0x111419, 0.94, 0.78, 1.5);
    panel.add(bg);

    const heading = this.add.text(18, 13, 'SURVIVOR UPGRADES', {
      fontFamily: FONTS.display,
      fontSize: '15px',
      fontStyle: 'bold',
      color: COLORS.oliveHex,
      letterSpacing: 1.5
    }).setOrigin(0, 0);
    panel.add(heading);

    const bonusTxt = this.add.text(w - 18, 15, `HP ${playerBonus.maxHealth}`, {
      fontFamily: FONTS.body,
      fontSize: '11px',
      fontStyle: 'bold',
      color: COLORS.boneHex
    }).setOrigin(1, 0);
    panel.add(bonusTxt);

    PLAYER_UPGRADES.forEach((upg, idx) => {
      const ry = headerH + idx * (rowH + rowGap);
      const lvl = pUpgrades[upg.id] || 0;
      const cost = getPlayerUpgradeCost(upg.id, lvl);
      const isMax = cost === null;
      const canBuy = !isMax && coins >= cost;

      const rowGfx = this.add.graphics();
      drawPanel(rowGfx, 14, ry, w - 28, rowH, isMax ? COLORS.green : 0x3b4048, 7, 0x0b0e13, 0.92, 0.65, 1);
      panel.add(rowGfx);

      const lbl = this.add.text(24, ry + 11, upg.label, {
        fontFamily: FONTS.display,
        fontSize: '13px',
        fontStyle: 'bold',
        color: COLORS.boneHex
      }).setOrigin(0, 0);
      panel.add(lbl);

      const pipGfx = this.add.graphics();
      for (let p = 0; p < upg.maxLevel; p++) {
        pipGfx.fillStyle(p < lvl ? COLORS.green : 0x252a33, 1);
        pipGfx.fillRoundedRect(24 + p * 22, ry + 34, 18, 7, 2);
      }
      panel.add(pipGfx);

      const buyW = 96;
      const buyBtn = createButton(this, {
        x: w - 24 - buyW / 2,
        y: ry + rowH / 2,
        width: buyW,
        height: 34,
        label: isMax ? 'MAXED' : `${cost} C`,
        variant: isMax ? 'success' : canBuy ? 'success' : 'ghost',
        disabled: !canBuy,
        fontSize: 12,
        radius: 6,
        onClick: () => {
          if (this.saveManager && this.saveManager.upgradePlayer(upg.id)) {
            this._playBuySfx();
            showToast(this, `${upg.label} -> LVL ${lvl + 1}`, COLORS.greenHex);
            this._buildUI();
          }
        }
      });
      panel.add(buyBtn);
    });

    this.scrollContainer.add(panel);
    return h;
  }
}

export default ShopScene;
