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
  isCompactViewport,
  playSfx,
  showToast
} from '../ui/MenuUI.js';

export class ShopScene extends Phaser.Scene {
  constructor() {
    super('ShopScene');
    this.selectedWeaponId = 'pistol';
    this.backdrop = null;
    this.content = null;
    this.scrollContainer = null;
    this.scrollY = 0;
    this.maxScroll = 0;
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
      this.scale.off('resize', this._onResize);
      this.input.off('wheel', this._onWheel);
      if (this.backdrop) {
        this.backdrop.destroy();
        this.backdrop = null;
      }
    });
  }

  _clearDragListeners() {
    for (const fn of this._dragCleanups) fn();
    this._dragCleanups = [];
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
    const compact = isCompactViewport(width, height);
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

    // Header
    const headerH = compact ? 64 : 74;
    const headerGfx = this.add.graphics();
    headerGfx.fillStyle(0x0b0d12, 0.94);
    headerGfx.fillRect(0, 0, width, headerH);
    headerGfx.fillStyle(COLORS.amber, 0.5);
    headerGfx.fillRect(0, headerH - 2, width, 2);
    this.content.add(headerGfx);

    const backBtn = createIconButton(this, {
      x: compact ? 30 : 38,
      y: headerH / 2,
      size: compact ? 38 : 42,
      icon: 'icon_arrow_left',
      glyph: '<',
      onClick: () => this.scene.start('MainMenuScene')
    });
    this.content.add(backBtn);

    const title = this.add.text(compact ? 64 : width / 2, headerH / 2, compact ? 'ARMORY' : 'ARMORY & UPGRADES', {
      fontFamily: FONTS.display,
      fontSize: compact ? '20px' : '26px',
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: compact ? 1.5 : 3
    }).setOrigin(compact ? 0 : 0.5, 0.5);
    this.content.add(title);

    // Coins pill top-right
    const coinPillW = compact ? 108 : 138;
    const coinPillH = 34;
    const coinX = width - (compact ? 14 : 24) - coinPillW / 2;
    const coinGfx = this.add.graphics();
    drawPanel(coinGfx, coinX - coinPillW / 2, headerH / 2 - coinPillH / 2, coinPillW, coinPillH, COLORS.gold, 8, 0x1e190b, 0.95, 0.9, 1.5);
    this.content.add(coinGfx);

    if (hasTexture(this, 'pickup_coin')) {
      const cIcon = this.add.image(coinX - coinPillW / 2 + 18, headerH / 2, 'pickup_coin').setDisplaySize(18, 18);
      this.content.add(cIcon);
    }
    const coinVal = this.add.text(coinX + 10, headerH / 2, formatNumber(data.coins), {
      fontFamily: FONTS.display,
      fontSize: compact ? '16px' : '18px',
      fontStyle: 'bold',
      color: COLORS.goldHex
    }).setOrigin(0.5);
    this.content.add(coinVal);

    // Weapon tabs bar
    const tabTop = headerH + 12;
    const tabH = compact ? 36 : 42;
    const tabAreaW = Math.min(width - (compact ? 20 : 48), 1080);
    const tabGap = 6;
    const tabW = Math.floor((tabAreaW - tabGap * (WEAPONS.length - 1)) / WEAPONS.length);
    const tabStartX = width / 2 - tabAreaW / 2 + tabW / 2;

    WEAPONS.forEach((w, i) => {
      const owned = data.unlockedWeapons.includes(w.id);
      const selected = w.id === this.selectedWeaponId;
      const tab = createButton(this, {
        x: tabStartX + i * (tabW + tabGap),
        y: tabTop + tabH / 2,
        width: tabW,
        height: tabH,
        label: compact ? w.shortName.slice(0, 5) : w.shortName,
        variant: selected ? 'amber' : owned ? 'secondary' : 'ghost',
        selected,
        fontSize: compact ? 11 : 14,
        radius: 6,
        onClick: () => {
          this.selectedWeaponId = w.id;
          this.scrollY = 0;
          this._buildUI();
        }
      });
      this.content.add(tab);
    });

    // Main content area (split columns on desktop, stacked scrollable on mobile)
    const bodyTop = tabTop + tabH + 14;
    const bodyH = Math.max(220, height - bodyTop - 12);
    this.listBaseY = bodyTop;

    const isWide = width >= 920;
    this.scrollContainer = this.add.container(0, bodyTop);
    const maskGfx = this.make.graphics({ add: false });
    maskGfx.fillRect(0, bodyTop, width, bodyH);
    this.scrollContainer.setMask(maskGfx.createGeometryMask());

    const containerW = Math.min(width - (compact ? 20 : 48), 1080);
    const originX = width / 2 - containerW / 2;

    let totalContentH = 0;

    if (isWide) {
      const leftW = Math.floor(containerW * 0.42);
      const rightW = containerW - leftW - 18;
      const leftH = this._drawWeaponShowcase(originX, 0, leftW, weaponDef, effStats, isUnlocked, isEquipped, data.coins);
      const upgH = this._drawWeaponUpgrades(originX + leftW + 18, 0, rightW, weaponDef, wUpgrades, isUnlocked, data.coins);
      const survH = this._drawSurvivorUpgrades(originX, Math.max(leftH + 14, upgH - 130), leftW, pUpgrades, playerBonus, data.coins);
      totalContentH = Math.max(leftH + 14 + survH, upgH);
    } else {
      let cy = 0;
      cy += this._drawWeaponShowcase(originX, cy, containerW, weaponDef, effStats, isUnlocked, isEquipped, data.coins) + 12;
      cy += this._drawWeaponUpgrades(originX, cy, containerW, weaponDef, wUpgrades, isUnlocked, data.coins) + 12;
      cy += this._drawSurvivorUpgrades(originX, cy, containerW, pUpgrades, playerBonus, data.coins);
      totalContentH = cy;
    }

    this.maxScroll = Math.max(0, totalContentH - bodyH + 16);
    this.scrollY = Phaser.Math.Clamp(this.scrollY, 0, this.maxScroll);
    this.scrollContainer.y = bodyTop - this.scrollY;
    this.content.add(this.scrollContainer);

    // Touch drag scroll on compact screens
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

  _drawWeaponShowcase(x, y, w, weaponDef, effStats, isUnlocked, isEquipped, coins) {
    const h = 248;
    const panel = this.add.container(x, y);
    const bg = this.add.graphics();
    drawPanel(bg, 0, 0, w, h, isEquipped ? COLORS.amber : isUnlocked ? COLORS.steel : 0x495057, 10, 0x111419, 0.94, 0.82, 1.8);
    panel.add(bg);

    // Weapon title & status badge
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

    // Silhouette display box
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

    // Description
    const desc = this.add.text(18, boxY + boxH + 10, weaponDef.description, {
      fontFamily: FONTS.body,
      fontSize: '12px',
      color: '#ced4da',
      wordWrap: { width: w - 36 }
    }).setOrigin(0, 0);
    panel.add(desc);

    // Live effective stats bar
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

    // Action button (Unlock / Equip / Equipped)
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
      const lockNote = this.add.text(w - 18, 14, 'UNLOCK WEAPON FIRST', {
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

      // Level pips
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
