import { COLORS, FONTS, PICKUPS, WEAPONS } from '../config.js';
import { computeTwinStickLayout, readSafeAreaInsets } from '../utils/mobileLayout.js';
import {
  createIconButton,
  drawPanel,
  formatNumber,
  hasTexture,
  isCompactViewport,
  isTouchDevice
} from './MenuUI.js';

const ROTATE_TIP_STORAGE_KEY = 'ss_rotate_tip_dismissed';
let rotateTipDismissedSession = false;

function isRotateTipDismissed() {
  if (rotateTipDismissedSession) return true;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      if (window.sessionStorage.getItem(ROTATE_TIP_STORAGE_KEY) === '1') {
        rotateTipDismissedSession = true;
        return true;
      }
    }
  } catch {
    // Ignore storage access errors in restricted webviews
  }
  return false;
}

function dismissRotateTip() {
  rotateTipDismissedSession = true;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(ROTATE_TIP_STORAGE_KEY, '1');
    }
  } catch {
    // Ignore storage access errors
  }
}

/**
 * Non-blocking dark survival HUD pinned to viewport coordinates.
 * Supports responsive Touch Landscape, Touch Portrait, and Desktop layouts
 * with safe-area cutout/notch inset handling.
 * Always draws Graphics backgrounds BEFORE adding text labels.
 */
export class HUD {
  constructor(scene, callbacks = {}) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.lastState = {};
    this.trailingHpRatio = 1;
    this.damageFlashAlpha = 0;
    this.reducedEffects = false;
    this.layoutMode = 'desktop';
    this.insets = { top: 0, right: 0, bottom: 0, left: 0 };
    this._bannerTimer = null;
    this._lastModeKey = '';
    this._lastHpBarKey = '';
    this._lastHpText = '';
    this._lastTierText = '';
    this._lastTierColor = '';
    this._lastWaveTitle = '';
    this._lastWaveSubText = '';
    this._lastWaveSubColor = '';
    this._lastBossBarKey = '';
    this._lastBossPanelKey = '';
    this._lastAbilityBgKey = '';
    this._lastAbilityBarKey = '';
    this._lastAbilityTextKey = '';
    this._abilityBounds = null;
    this._buffStackDown = false;
    this._buffCompact = false;
    this._buffStep = 34;
    this._trBounds = null;
    this._blBounds = null;
    this._rotateTipBounds = null;
    this._rotateTipNormalY = 0;
    this._rotateTipBossY = 0;

    this.root = scene.add.container(0, 0);
    this.root.setScrollFactor(0);
    this.root.setDepth(200);

    // Damage / low-HP screen-edge vignette (drawn below interactive widgets)
    this.vignetteGfx = scene.add.graphics();
    this.vignetteGfx.setScrollFactor(0);
    this.vignetteGfx.setDepth(195);

    this._buildTopLeft();
    this._buildTopCenter();
    this._buildRotateTip();
    this._buildTopRight();
    this._buildBottomLeft();
    this._buildAbilityBadge();
    this._buildBottomRight();
    this._buildBanner();

    this.resize(scene.scale.width, scene.scale.height);
  }

  _readSafeInsets() {
    return readSafeAreaInsets();
  }

  _buildTopLeft() {
    this.tlContainer = this.scene.add.container(0, 0);
    this.tlBg = this.scene.add.graphics();
    this.tlContainer.add(this.tlBg);

    this.hpBarBg = this.scene.add.graphics();
    this.tlContainer.add(this.hpBarBg);

    this.hpIcon = hasTexture(this.scene, 'pickup_health')
      ? this.scene.add.image(14, 15, 'pickup_health').setDisplaySize(16, 16)
      : null;
    if (this.hpIcon) this.tlContainer.add(this.hpIcon);

    this.hpText = this.scene.add.text(0, 0, '100 / 100', {
      fontFamily: FONTS.display,
      fontSize: '13px',
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: 0.6
    }).setOrigin(0.5);
    this.tlContainer.add(this.hpText);

    // Coins pill
    this.coinsBg = this.scene.add.graphics();
    this.tlContainer.add(this.coinsBg);
    this.coinsIcon = hasTexture(this.scene, 'pickup_coin')
      ? this.scene.add.image(0, 0, 'pickup_coin').setDisplaySize(16, 16)
      : null;
    if (this.coinsIcon) this.tlContainer.add(this.coinsIcon);
    this.coinsText = this.scene.add.text(0, 0, '0', {
      fontFamily: FONTS.display,
      fontSize: '14px',
      fontStyle: 'bold',
      color: COLORS.goldHex
    }).setOrigin(0, 0.5);
    this.tlContainer.add(this.coinsText);

    // Kills pill
    this.killsBg = this.scene.add.graphics();
    this.tlContainer.add(this.killsBg);
    this.killsIcon = hasTexture(this.scene, 'icon_skull')
      ? this.scene.add.image(0, 0, 'icon_skull').setDisplaySize(16, 16).setTint(0xff6b6b)
      : null;
    if (this.killsIcon) this.tlContainer.add(this.killsIcon);
    this.killsText = this.scene.add.text(0, 0, '0', {
      fontFamily: FONTS.display,
      fontSize: '14px',
      fontStyle: 'bold',
      color: COLORS.boneHex
    }).setOrigin(0, 0.5);
    this.tlContainer.add(this.killsText);

    this.root.add(this.tlContainer);
  }

  _buildTopCenter() {
    this.tcContainer = this.scene.add.container(0, 0);
    this.waveBg = this.scene.add.graphics();
    this.tcContainer.add(this.waveBg);

    this.tierText = this.scene.add.text(0, -18, 'TIER I — OUTBREAK', {
      fontFamily: FONTS.display,
      fontSize: '9px',
      fontStyle: 'bold',
      color: '#adb5bd',
      letterSpacing: 1
    }).setOrigin(0.5);
    this.waveTitleText = this.scene.add.text(0, -2, 'WAVE 01', {
      fontFamily: FONTS.display,
      fontSize: '17px',
      fontStyle: 'bold',
      color: COLORS.amberHex,
      letterSpacing: 1.5
    }).setOrigin(0.5);
    this.waveSubText = this.scene.add.text(0, 15, '0 LEFT', {
      fontFamily: FONTS.body,
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#ced4da'
    }).setOrigin(0.5);
    this.tcContainer.add([this.tierText, this.waveTitleText, this.waveSubText]);

    // Boss HP bar directly beneath wave indicator
    this.bossContainer = this.scene.add.container(0, 56);
    this.bossBg = this.scene.add.graphics();
    this.bossBarGfx = this.scene.add.graphics();
    this.bossContainer.add([this.bossBg, this.bossBarGfx]);

    this.bossIcon = hasTexture(this.scene, 'icon_boss')
      ? this.scene.add.image(0, -10, 'icon_boss').setDisplaySize(16, 16).setTint(COLORS.danger)
      : null;
    if (this.bossIcon) this.bossContainer.add(this.bossIcon);

    this.bossNameText = this.scene.add.text(0, -11, 'BOSS', {
      fontFamily: FONTS.display,
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#ff5252',
      letterSpacing: 1.2
    }).setOrigin(0.5);
    this.bossHpText = this.scene.add.text(0, 8, '', {
      fontFamily: FONTS.body,
      fontSize: '10px',
      fontStyle: 'bold',
      color: COLORS.boneHex
    }).setOrigin(0.5);
    this.bossContainer.add([this.bossNameText, this.bossHpText]);
    this.bossContainer.setVisible(false);
    this.tcContainer.add(this.bossContainer);

    this.root.add(this.tcContainer);
  }

  _buildRotateTip() {
    this.rotateTipContainer = this.scene.add.container(0, 0);
    this.rotateTipBg = this.scene.add.graphics();
    this.rotateTipContainer.add(this.rotateTipBg);

    this.rotateTipText = this.scene.add.text(-12, 0, 'ROTATE FOR BEST TWIN-STICK VIEW', {
      fontFamily: FONTS.display,
      fontSize: '10px',
      fontStyle: 'bold',
      color: COLORS.amberHex,
      letterSpacing: 0.7
    }).setOrigin(0.5);
    this.rotateTipContainer.add(this.rotateTipText);

    this.rotateTipClose = this.scene.add.text(0, -0.5, '×', {
      fontFamily: FONTS.body,
      fontSize: '16px',
      fontStyle: 'bold',
      color: COLORS.boneHex
    }).setOrigin(0.5);
    this.rotateTipContainer.add(this.rotateTipClose);

    this.rotateTipHit = this.scene.add.zone(0, 0, 34, 30).setScrollFactor(0).setInteractive({ useHandCursor: true });
    this.rotateTipHit.on('pointerup', () => {
      dismissRotateTip();
      this.rotateTipContainer.setVisible(false);
    });
    this.rotateTipContainer.add(this.rotateTipHit);
    this.rotateTipContainer.setVisible(false);

    this.root.add(this.rotateTipContainer);
  }

  _buildTopRight() {
    this.trContainer = this.scene.add.container(0, 0);

    // Shooting mode badge (MANUAL / AUTO) — clickable toggle (min 40px tall touch target)
    this.modeContainer = this.scene.add.container(0, 0);
    this.modeBg = this.scene.add.graphics();
    this.modeContainer.add(this.modeBg);
    this.modeText = this.scene.add.text(0, 0, 'MANUAL', {
      fontFamily: FONTS.display,
      fontSize: '12px',
      fontStyle: 'bold',
      color: COLORS.amberHex,
      letterSpacing: 1
    }).setOrigin(0.5);
    this.modeContainer.add(this.modeText);
    this.modeHit = this.scene.add.zone(0, 0, 78, 40).setScrollFactor(0).setInteractive({ useHandCursor: true });
    this.modeHit.on('pointerup', () => {
      if (typeof this.callbacks.onToggleShootingMode === 'function') {
        this.callbacks.onToggleShootingMode();
      }
    });
    this.modeContainer.add(this.modeHit);
    this.trContainer.add(this.modeContainer);

    this.muteBtn = createIconButton(this.scene, {
      x: 0,
      y: 0,
      size: 40,
      icon: 'icon_sound_on',
      glyph: '♪',
      onClick: () => {
        if (typeof this.callbacks.onToggleMute === 'function') {
          this.callbacks.onToggleMute();
        }
      }
    });
    this.trContainer.add(this.muteBtn);

    this.pauseBtn = createIconButton(this.scene, {
      x: 0,
      y: 0,
      size: 40,
      icon: 'icon_pause',
      glyph: 'II',
      onClick: () => {
        if (typeof this.callbacks.onPause === 'function') {
          this.callbacks.onPause();
        }
      }
    });
    this.trContainer.add(this.pauseBtn);

    this.root.add(this.trContainer);
  }

  _buildBottomLeft() {
    this.blContainer = this.scene.add.container(0, 0);
    this.weaponBg = this.scene.add.graphics();
    this.reloadBarGfx = this.scene.add.graphics();
    this.blContainer.add([this.weaponBg, this.reloadBarGfx]);

    this.weaponIcon = this.scene.add.image(40, 26, hasTexture(this.scene, 'weapon_pistol') ? 'weapon_pistol' : 'icon_gun');
    this.weaponIcon.setVisible(hasTexture(this.scene, 'weapon_pistol') || hasTexture(this.scene, 'icon_gun'));
    this.blContainer.add(this.weaponIcon);

    this.weaponNameText = this.scene.add.text(0, 0, 'M9 PISTOL', {
      fontFamily: FONTS.display,
      fontSize: '14px',
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: 1
    }).setOrigin(0, 0.5);
    this.ammoText = this.scene.add.text(0, 0, '12 / ∞', {
      fontFamily: FONTS.display,
      fontSize: '20px',
      fontStyle: 'bold',
      color: COLORS.amberHex
    }).setOrigin(1, 0.5);
    this.reloadLabel = this.scene.add.text(0, 0, 'RELOADING', {
      fontFamily: FONTS.display,
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#ffd43b',
      letterSpacing: 1
    }).setOrigin(0.5);
    this.reloadLabel.setVisible(false);

    this.blContainer.add([this.weaponNameText, this.ammoText, this.reloadLabel]);

    // Quick-slot numbers [1]-[5] (desktop)
    this.slotItems = [];
    this.slotsContainer = this.scene.add.container(0, 0);
    for (let i = 0; i < WEAPONS.length; i++) {
      const wDef = WEAPONS[i];
      const slot = this.scene.add.container(i * 42, 0);
      const bg = this.scene.add.graphics();
      const numTxt = this.scene.add.text(0, 0, String(i + 1), {
        fontFamily: FONTS.display,
        fontSize: '13px',
        fontStyle: 'bold',
        color: COLORS.boneHex
      }).setOrigin(0.5);
      slot.add([bg, numTxt]);

      const hit = this.scene.add.zone(0, 0, 36, 28).setScrollFactor(0).setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => {
        if (typeof this.callbacks.onSelectWeapon === 'function') {
          this.callbacks.onSelectWeapon(wDef.id);
        }
      });
      slot.add(hit);
      this.slotsContainer.add(slot);
      this.slotItems.push({ id: wDef.id, container: slot, bg, numTxt, unlocked: wDef.unlockCost === 0, active: i === 0 });
    }
    this.blContainer.add(this.slotsContainer);

    this.root.add(this.blContainer);
  }

  _buildAbilityBadge() {
    this.abilityContainer = this.scene.add.container(0, 0);
    this.abilityBg = this.scene.add.graphics();
    this.abilityBarGfx = this.scene.add.graphics();
    this.abilityKeyBg = this.scene.add.graphics();
    this.abilityContainer.add([this.abilityBg, this.abilityBarGfx, this.abilityKeyBg]);

    this.abilityKeyText = this.scene.add.text(30, 16, 'SPACE', {
      fontFamily: FONTS.display,
      fontSize: '9px',
      fontStyle: 'bold',
      color: COLORS.cyanHex,
      letterSpacing: 0.7
    }).setOrigin(0.5);

    this.abilityClassText = this.scene.add.text(56, 16, '', {
      fontFamily: FONTS.display,
      fontSize: '9px',
      fontStyle: 'bold',
      color: '#9aa0a6',
      letterSpacing: 0.9
    }).setOrigin(0, 0.5);

    this.abilityNameText = this.scene.add.text(10, 32, 'SKILL', {
      fontFamily: FONTS.display,
      fontSize: '13px',
      fontStyle: 'bold',
      color: COLORS.cyanHex,
      letterSpacing: 0.8
    }).setOrigin(0, 0.5);

    this.abilityStatusText = this.scene.add.text(206, 32, 'READY', {
      fontFamily: FONTS.display,
      fontSize: '12px',
      fontStyle: 'bold',
      color: COLORS.cyanHex,
      letterSpacing: 0.8
    }).setOrigin(1, 0.5);

    this.abilityPassiveText = this.scene.add.text(10, 45, '', {
      fontFamily: FONTS.body,
      fontSize: '9px',
      fontStyle: 'bold',
      color: '#868e96'
    }).setOrigin(0, 0.5);

    this.abilityContainer.add([
      this.abilityKeyText,
      this.abilityClassText,
      this.abilityNameText,
      this.abilityStatusText,
      this.abilityPassiveText
    ]);
    this.abilityContainer.setVisible(false);

    this.abilityHit = this.scene.add.zone(108, 31, 216, 62).setScrollFactor(0).setInteractive({ useHandCursor: true });
    this.abilityHit.on('pointerup', () => {
      if (typeof this.callbacks.onUseAbility === 'function') {
        this.callbacks.onUseAbility();
      }
    });
    this.abilityContainer.add(this.abilityHit);

    this.root.add(this.abilityContainer);
  }

  _buildBottomRight() {
    this.brContainer = this.scene.add.container(0, 0);
    this.buffNodes = {};
    const buffKeys = [
      { key: 'damage', label: '2X DMG', color: COLORS.danger, hex: '#ff5252', icon: 'pickup_damage' },
      { key: 'speed', label: 'HASTE', color: COLORS.cyan, hex: '#74c0fc', icon: 'pickup_speed' },
      { key: 'shield', label: 'SHIELD', color: 0x74c0fc, hex: '#a5d8ff', icon: 'pickup_shield' }
    ];

    for (const def of buffKeys) {
      const c = this.scene.add.container(0, 0);
      const bg = this.scene.add.graphics();
      const bar = this.scene.add.graphics();
      c.add([bg, bar]);

      const icon = hasTexture(this.scene, def.icon)
        ? this.scene.add.image(-32, 0, def.icon).setDisplaySize(16, 16)
        : null;
      if (icon) c.add(icon);

      const label = this.scene.add.text(icon ? -18 : -40, -3, def.label, {
        fontFamily: FONTS.display,
        fontSize: '11px',
        fontStyle: 'bold',
        color: def.hex,
        letterSpacing: 0.8
      }).setOrigin(0, 0.5);
      const secText = this.scene.add.text(44, -3, '0s', {
        fontFamily: FONTS.body,
        fontSize: '11px',
        fontStyle: 'bold',
        color: COLORS.boneHex
      }).setOrigin(1, 0.5);
      c.add([label, secText]);
      c.setVisible(false);

      this.brContainer.add(c);
      this.buffNodes[def.key] = {
        container: c,
        bg,
        bar,
        icon,
        label,
        secText,
        def,
        maxDuration: PICKUPS[def.key]?.durationMs || 10000,
        lastBgKey: '',
        lastBarKey: '',
        lastSecText: ''
      };
    }

    this.root.add(this.brContainer);
  }

  _buildBanner() {
    this.bannerContainer = this.scene.add.container(0, 0);
    this.bannerBg = this.scene.add.graphics();
    this.bannerContainer.add(this.bannerBg);

    this.bannerTitle = this.scene.add.text(0, -10, '', {
      fontFamily: FONTS.display,
      fontSize: '30px',
      fontStyle: 'bold',
      color: COLORS.amberHex,
      letterSpacing: 3
    }).setOrigin(0.5);
    this.bannerSub = this.scene.add.text(0, 18, '', {
      fontFamily: FONTS.body,
      fontSize: '13px',
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: 1.5
    }).setOrigin(0.5);
    this.bannerContainer.add([this.bannerTitle, this.bannerSub]);
    this.bannerContainer.setAlpha(0);
    this.bannerContainer.setVisible(false);
    this.root.add(this.bannerContainer);
  }

  showBanner(title, subtitle = '', colorHex = COLORS.amberHex, durationMs = 2000) {
    if (!this.bannerContainer?.scene) return;
    if (this._bannerTimer) {
      this._bannerTimer.remove(false);
      this._bannerTimer = null;
    }
    this.scene.tweens.killTweensOf(this.bannerContainer);

    const safeTop = this.insets?.top || 0;
    const safeLeft = this.insets?.left || 0;
    const safeRight = this.insets?.right || 0;
    const vpW = this.scene.scale.width;
    const vpH = this.scene.scale.height;
    const isLandscape = this.layoutMode === 'touch-landscape';

    const w = Math.min(vpW - safeLeft - safeRight - 36, isLandscape ? 360 : 420);
    const h = subtitle ? (isLandscape ? 64 : 74) : (isLandscape ? 46 : 52);
    const borderCol = Phaser.Display.Color.HexStringToColor(colorHex).color || COLORS.amber;

    this.bannerBg.clear();
    this.bannerBg.fillStyle(0x0b0d12, 0.88);
    this.bannerBg.fillRoundedRect(-w / 2, -h / 2, w, h, 8);
    this.bannerBg.fillStyle(borderCol, 0.92);
    this.bannerBg.fillRect(-w / 2 + 12, -h / 2, w - 24, 3);
    this.bannerBg.fillRect(-w / 2 + 12, h / 2 - 3, w - 24, 3);

    this.bannerTitle.setFontSize(isLandscape ? '24px' : '30px');
    this.bannerTitle.setText(String(title).toUpperCase());
    this.bannerTitle.setColor(colorHex);
    this.bannerTitle.setY(subtitle ? (isLandscape ? -8 : -10) : 0);
    this.bannerSub.setFontSize(isLandscape ? '11px' : '13px');
    this.bannerSub.setText(subtitle ? String(subtitle).toUpperCase() : '');
    this.bannerSub.setVisible(Boolean(subtitle));

    const bannerY = isLandscape
      ? Math.max(safeTop + 128, vpH * 0.34)
      : Math.max(safeTop + 132, vpH * 0.24);
    this.bannerContainer.setPosition(vpW / 2, bannerY);
    this.bannerContainer.setVisible(true);
    this.bannerContainer.setAlpha(0);
    this.bannerContainer.setScale(0.92);

    this.scene.tweens.add({
      targets: this.bannerContainer,
      alpha: 1,
      scale: 1,
      duration: 200,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        if (!this.bannerContainer?.scene) return;
        this._bannerTimer = this.scene.time.delayedCall(durationMs, () => {
          this._bannerTimer = null;
          if (!this.bannerContainer?.scene) return;
          this.scene.tweens.add({
            targets: this.bannerContainer,
            alpha: 0,
            scale: 1.03,
            duration: 280,
            ease: 'Cubic.easeIn',
            onComplete: () => {
              this.bannerContainer.setVisible(false);
            }
          });
        });
      }
    });
  }

  flashDamage(intensity = 0.52) {
    if (this.reducedEffects) {
      this.damageFlashAlpha = Math.max(this.damageFlashAlpha, intensity * 0.45);
    } else {
      this.damageFlashAlpha = Math.max(this.damageFlashAlpha, intensity);
    }
  }

  resize(width, height) {
    this.vpWidth = width;
    this.vpHeight = height;
    this.insets = this._readSafeInsets();
    const { top: safeTop, right: safeRight, bottom: safeBottom, left: safeLeft } = this.insets;
    const availW = Math.max(240, width - safeLeft - safeRight);

    const isTouch = isTouchDevice(this.scene) || isCompactViewport(width, height);
    const isTouchLandscape = isTouch && width >= height;
    const isTouchPortrait = isTouch && height > width;
    this.layoutMode = isTouchLandscape ? 'touch-landscape' : isTouchPortrait ? 'touch-portrait' : 'desktop';
    this.compact = isTouchLandscape || isTouchPortrait;

    // Reset dirty-check caches so layout geometry redraws cleanly
    this._lastModeKey = '';
    this._lastHpBarKey = '';
    this._lastBossBarKey = '';
    this._lastBossPanelKey = '';
    this._lastAbilityBgKey = '';
    this._lastAbilityBarKey = '';
    this._lastAbilityTextKey = '';
    for (const node of Object.values(this.buffNodes)) {
      node.lastBgKey = '';
      node.lastBarKey = '';
    }
    for (const slot of this.slotItems) {
      slot.lastKey = '';
    }

    const padX = this.compact ? 10 : 16;
    const padY = isTouchLandscape ? 8 : (this.compact ? 10 : 16);

    // ── Top-Left: HP Bar + Coins & Kills pills ──
    const tlX = safeLeft + padX;
    const tlY = safeTop + padY;
    this.tlContainer.setPosition(tlX, tlY);

    if (isTouchLandscape) {
      this.hpBarW = Math.min(138, Math.floor(availW * 0.22));
      this.hpBarH = 17;
    } else if (isTouchPortrait) {
      this.hpBarW = Math.min(152, Math.floor(availW * 0.42));
      this.hpBarH = 18;
    } else {
      this.hpBarW = 196;
      this.hpBarH = 22;
    }

    const pillH = isTouchLandscape ? 21 : (isTouchPortrait ? 23 : 24);
    const pillY = this.hpBarH + (isTouchLandscape ? 11 : (isTouchPortrait ? 12 : 14));
    const pillW = Math.floor((this.hpBarW - 6) / 2);
    const tlH = pillY + pillH + (this.compact ? 6 : 7);

    drawPanel(this.tlBg, 0, 0, this.hpBarW + 12, tlH, COLORS.steel, 8, 0x111419, 0.88, 0.6, 1.2);
    if (this.hpIcon) this.hpIcon.setPosition(15, 6 + this.hpBarH / 2);
    this.hpText.setPosition(6 + this.hpBarW / 2 + (this.hpIcon ? 6 : 0), 6 + this.hpBarH / 2);
    this.hpText.setFontSize(this.compact ? '11px' : '13px');

    drawPanel(this.coinsBg, 6, pillY, pillW, pillH, COLORS.gold, 6, 0x191711, 0.9, 0.55, 1);
    if (this.coinsIcon) this.coinsIcon.setPosition(18, pillY + pillH / 2);
    this.coinsText.setPosition(this.coinsIcon ? 30 : 14, pillY + pillH / 2);
    this.coinsText.setFontSize(this.compact ? '12px' : '13px');

    const kX = 6 + pillW + 6;
    drawPanel(this.killsBg, kX, pillY, pillW, pillH, COLORS.blood, 6, 0x1b1214, 0.9, 0.55, 1);
    if (this.killsIcon) this.killsIcon.setPosition(kX + 12, pillY + pillH / 2);
    this.killsText.setPosition(kX + (this.killsIcon ? 24 : 10), pillY + pillH / 2);
    this.killsText.setFontSize(this.compact ? '12px' : '13px');

    // ── Top-Center: Wave Indicator + Tier + Boss HP Bar ──
    const waveW = isTouchLandscape ? 152 : (isTouchPortrait ? 158 : 186);
    const waveH = isTouchLandscape ? 46 : (isTouchPortrait ? 48 : 58);
    this.waveW = waveW;
    const tcX = Math.round(width / 2);
    const tcY = isTouchPortrait
      ? tlY + tlH + 8 + Math.round(waveH / 2)
      : safeTop + padY + Math.round(waveH / 2);
    this.tcContainer.setPosition(tcX, tcY);
    drawPanel(this.waveBg, -waveW / 2, -waveH / 2, waveW, waveH, COLORS.amber, 8, 0x111419, 0.88, 0.72, 1.5);
    this.tierText.setFontSize(isTouchLandscape ? '8px' : (isTouchPortrait ? '8px' : '9px'));
    this.tierText.setY(isTouchLandscape ? -15 : (isTouchPortrait ? -16 : -19));
    this.waveTitleText.setFontSize(isTouchLandscape ? '13px' : (isTouchPortrait ? '14px' : '17px'));
    this.waveTitleText.setY(isTouchLandscape ? -2 : (isTouchPortrait ? -2 : -3));
    this.waveSubText.setFontSize(isTouchLandscape ? '9px' : '10px');
    this.waveSubText.setY(isTouchLandscape ? 13 : (isTouchPortrait ? 14 : 16));

    // Boss HP bar directly beneath wave indicator
    this.bossBarW = isTouchLandscape
      ? Math.min(availW - 40, 260)
      : isTouchPortrait
        ? Math.min(availW - 36, 290)
        : Math.min(availW - 36, 380);
    const bossPanelH = isTouchLandscape ? 38 : (isTouchPortrait ? 42 : 46);
    const bossOffsetY = Math.round(waveH / 2 + (isTouchLandscape ? 24 : 28));
    this.bossPanelH = bossPanelH;
    this.bossContainer.setPosition(0, bossOffsetY);
    drawPanel(
      this.bossBg,
      -this.bossBarW / 2 - 10,
      -Math.round(bossPanelH / 2),
      this.bossBarW + 20,
      bossPanelH,
      COLORS.danger,
      8,
      0x140b0e,
      0.92,
      0.88,
      1.8
    );

    // ── Rotate-to-Landscape Tip Pill (Touch Portrait only, dismissible) ──
    const tipW = Math.min(availW - 28, 256);
    const tipH = 26;
    const waveBottom = tcY + Math.round(waveH / 2);
    const bossBottom = tcY + bossOffsetY + Math.round(bossPanelH / 2);
    this._rotateTipNormalY = waveBottom + 19;
    this._rotateTipBossY = bossBottom + 18;
    const tipY = this.bossContainer.visible ? this._rotateTipBossY : this._rotateTipNormalY;

    this.rotateTipContainer.setPosition(tcX, tipY);
    drawPanel(this.rotateTipBg, -tipW / 2, -tipH / 2, tipW, tipH, COLORS.amber, 13, 0x0f141d, 0.88, 0.65, 1.2);
    this.rotateTipText.setPosition(-12, 0);
    this.rotateTipClose.setPosition(tipW / 2 - 15, -0.5);
    this.rotateTipHit.setPosition(tipW / 2 - 16, 0);
    this.rotateTipHit.setSize(34, 30);
    this.rotateTipContainer.setVisible(isTouchPortrait && !isRotateTipDismissed());
    this._rotateTipBounds = {
      left: tcX - tipW / 2 - 4,
      right: tcX + tipW / 2 + 4,
      top: tipY - tipH / 2 - 4,
      bottom: tipY + tipH / 2 + 4
    };

    // ── Top-Right: MODE badge, MUTE, PAUSE (40×40 min touch targets) ──
    const trX = width - safeRight - padX;
    const trY = safeTop + padY;
    const btnSize = 40;
    const btnGap = 6;
    this.trContainer.setPosition(trX, trY);
    this.pauseBtn.setPosition(-btnSize / 2, btnSize / 2);
    this.muteBtn.setPosition(-(btnSize + btnGap + btnSize / 2), btnSize / 2);
    const modeW = isTouchPortrait ? 66 : (isTouchLandscape ? 72 : 78);
    const modeH = 40;
    this.modeW = modeW;
    this.modeH = modeH;
    const modeCenterX = -(btnSize * 2 + btnGap * 2 + modeW / 2);
    this.modeContainer.setPosition(modeCenterX, btnSize / 2);
    this.modeHit.setSize(modeW, modeH);
    this._drawModeBadge(this.lastState.shootingMode || 'manual', true);

    this._trBounds = {
      left: trX + modeCenterX - modeW / 2 - 4,
      right: trX + 4,
      top: trY - 4,
      bottom: trY + btnSize + 4
    };

    // ── Weapon Card (`blContainer`) ──
    const slotsVisible = !isTouch;
    this.slotsContainer.setVisible(slotsVisible);

    let cardW;
    let cardH;
    let blX;
    let blY;

    if (isTouchLandscape || isTouchPortrait) {
      // Shared layout math guarantees zero overlap with SWAP/RLD hit bounds & twin joysticks
      const shared = computeTwinStickLayout(width, height, {
        top: safeTop,
        right: safeRight,
        bottom: safeBottom,
        left: safeLeft
      });
      cardW = shared.weaponCard.w;
      cardH = shared.weaponCard.h;
      blX = shared.weaponCard.x;
      blY = shared.weaponCard.y;
    } else {
      // Classic desktop bottom-left + clickable [1]-[5] slots
      cardW = 234;
      cardH = 62;
      blX = safeLeft + padX;
      blY = Math.round(height - safeBottom - padY - cardH);
    }

    this.cardW = cardW;
    this.cardH = cardH;
    this.blContainer.setPosition(blX, Math.max(120, blY));

    drawPanel(this.weaponBg, 0, 0, cardW, cardH, COLORS.steel, 8, 0x111419, 0.9, 0.72, 1.5);
    if (isTouchLandscape) {
      this.weaponIcon.setPosition(30, 23);
      this.weaponNameText.setPosition(58, 13);
      this.weaponNameText.setFontSize('11px');
      this.ammoText.setPosition(cardW - 10, 24);
      this.ammoText.setFontSize('18px');
      this.reloadLabel.setOrigin(0, 0.5);
      this.reloadLabel.setPosition(58, 33);
      this.reloadLabel.setFontSize('9px');
    } else if (isTouchPortrait) {
      this.weaponIcon.setPosition(34, 27);
      this.weaponNameText.setPosition(64, 16);
      this.weaponNameText.setFontSize('12px');
      this.ammoText.setPosition(cardW - 12, 28);
      this.ammoText.setFontSize('18px');
      this.reloadLabel.setOrigin(0, 0.5);
      this.reloadLabel.setPosition(64, 37);
      this.reloadLabel.setFontSize('10px');
    } else {
      this.weaponIcon.setPosition(42, cardH / 2);
      this.weaponNameText.setPosition(78, 16);
      this.weaponNameText.setFontSize('13px');
      this.ammoText.setPosition(cardW - 12, cardH / 2 + 6);
      this.ammoText.setFontSize('21px');
      this.reloadLabel.setOrigin(0.5);
      this.reloadLabel.setPosition(cardW / 2, cardH - 13);
      this.reloadLabel.setFontSize('10px');
    }

    this.slotsContainer.setPosition(18, -22);

    const effectiveBlY = this.blContainer.y;
    this._blBounds = {
      left: blX - 4,
      right: blX + (slotsVisible ? Math.max(cardW, 214) : cardW) + 4,
      top: slotsVisible ? effectiveBlY - 38 : effectiveBlY - 4,
      bottom: effectiveBlY + cardH + 4
    };

    // ── Desktop Active Ability Badge (hidden on compact touch viewports where VirtualJoystick.abilityBtn shows) ──
    const abW = 216;
    const abH = cardH;
    this.abilityCardW = abW;
    this.abilityCardH = abH;
    if (isTouch) {
      this.abilityContainer.setVisible(false);
      this._abilityBounds = null;
    } else {
      const stackAbove = availW < 620;
      const abX = stackAbove ? blX : blX + cardW + 12;
      const abY = stackAbove
        ? (slotsVisible ? effectiveBlY - 38 : effectiveBlY) - abH - 8
        : effectiveBlY;
      this.abilityContainer.setPosition(abX, abY);
      this.abilityHit.setPosition(abW / 2, abH / 2);
      this.abilityHit.setSize(abW, abH);
      this.abilityContainer.setVisible(Boolean(this.lastState.ability));
      this._abilityBounds = {
        left: abX - 4,
        right: abX + abW + 4,
        top: abY - 4,
        bottom: abY + abH + 4
      };
    }

    // ── Active Buffs (`brContainer`) ──
    if (isTouchLandscape) {
      // Stacked neatly on upper-left below HP panel (never overlaps right aim stick!)
      this._buffStackDown = true;
      this._buffCompact = true;
      this._buffStep = 28;
      this.brContainer.setPosition(tlX + 48, tlY + tlH + 18);
    } else if (isTouchPortrait) {
      // Right-aligned cleanly above weapon card (clear of both joysticks)
      this._buffStackDown = false;
      this._buffCompact = false;
      this._buffStep = 34;
      this.brContainer.setPosition(width - safeRight - padX - 54, effectiveBlY - 22);
    } else {
      // Desktop bottom-right stack
      this._buffStackDown = false;
      this._buffCompact = false;
      this._buffStep = 34;
      this.brContainer.setPosition(width - safeRight - padX - 56, height - safeBottom - padY - 20);
    }

    // Re-render dynamic portions with cached state
    if (Object.keys(this.lastState).length > 0) {
      this.update(this.lastState);
    }
  }

  _drawModeBadge(mode, force = false) {
    const isAuto = String(mode).toLowerCase() === 'auto';
    const w = this.modeW || 78;
    const h = this.modeH || 40;
    const key = `${isAuto ? 'auto' : 'manual'}:${w}:${h}`;
    if (!force && this._lastModeKey === key) return;
    this._lastModeKey = key;
    drawPanel(this.modeBg, -w / 2, -h / 2, w, h, isAuto ? COLORS.green : COLORS.amber, 8, isAuto ? 0x102418 : 0x1c160f, 0.9, 0.8, 1.5);
    this.modeText.setText(isAuto ? 'AUTO' : 'MANUAL');
    this.modeText.setColor(isAuto ? COLORS.greenHex : COLORS.amberHex);
  }

  update(state = {}) {
    this.lastState = { ...this.lastState, ...state };
    const s = this.lastState;
    this.reducedEffects = Boolean(s.reducedEffects);

    // Health bar
    const hp = Math.max(0, Math.round(s.hp ?? 100));
    const maxHp = Math.max(1, Math.round(s.maxHp ?? 100));
    const hpRatio = Phaser.Math.Clamp(hp / maxHp, 0, 1);
    this.trailingHpRatio = Phaser.Math.Linear(this.trailingHpRatio, hpRatio, 0.14);

    const bx = 6;
    const by = 6;
    const bw = this.hpBarW || 180;
    const bh = this.hpBarH || 20;
    const hasShield = (s.buffs?.shield || 0) > 0;
    const hpBarKey = `${Math.round(hpRatio * 400)}:${Math.round(this.trailingHpRatio * 400)}:${hasShield ? 1 : 0}:${bw}:${bh}`;
    if (hpBarKey !== this._lastHpBarKey) {
      this._lastHpBarKey = hpBarKey;
      this.hpBarBg.clear();
      this.hpBarBg.fillStyle(0x0a0c10, 0.95);
      this.hpBarBg.fillRoundedRect(bx, by, bw, bh, 5);
      // Trailing damage bar
      if (this.trailingHpRatio > hpRatio) {
        this.hpBarBg.fillStyle(0xffd43b, 0.55);
        this.hpBarBg.fillRoundedRect(bx + 2, by + 2, Math.max(0, (bw - 4) * this.trailingHpRatio), bh - 4, 4);
      }
      // Live HP fill
      const hpColor = hasShield
        ? 0x4dabf7
        : hpRatio > 0.55
          ? COLORS.green
          : hpRatio > 0.28
            ? COLORS.amber
            : COLORS.danger;
      if (hpRatio > 0) {
        this.hpBarBg.fillStyle(hpColor, 0.95);
        this.hpBarBg.fillRoundedRect(bx + 2, by + 2, Math.max(4, (bw - 4) * hpRatio), bh - 4, 4);
      }
      this.hpBarBg.lineStyle(1, hasShield ? 0x74c0fc : 0x495057, 0.85);
      this.hpBarBg.strokeRoundedRect(bx, by, bw, bh, 5);
    }

    const nextHpText = hasShield ? `${hp}/${maxHp} SHD` : `${hp} / ${maxHp}`;
    if (nextHpText !== this._lastHpText) {
      this._lastHpText = nextHpText;
      this.hpText.setText(nextHpText);
    }

    // Coins & kills
    this.coinsText.setText(formatNumber(s.coins ?? 0));
    this.killsText.setText(formatNumber(s.kills ?? 0));

    // Wave info, tier & intermission / event display
    const waveNum = Math.max(1, s.wave ?? 1);
    const remaining = s.enemiesRemaining ?? s.zombiesRemaining ?? 0;

    // Tier line (uses explicit payload or derives tier from wave number)
    let tierStr = '';
    let tierCol = '#adb5bd';
    const explicitTier = s.tierLabel || s.tier?.label || s.waveTier?.label;
    if (explicitTier) {
      tierStr = String(explicitTier).toUpperCase();
      tierCol = s.tierColorHex || s.tier?.colorHex || s.waveTier?.colorHex || '#ffb347';
    } else if (waveNum >= 16) {
      tierStr = 'TIER IV — ENDLESS OVERRUN';
      tierCol = COLORS.dangerHex;
    } else if (waveNum >= 11) {
      tierStr = 'TIER III — CONTAINMENT';
      tierCol = '#ff8a4c';
    } else if (waveNum >= 6) {
      tierStr = 'TIER II — ESCALATION';
      tierCol = COLORS.amberHex;
    } else {
      tierStr = 'TIER I — OUTBREAK';
      tierCol = '#adb5bd';
    }
    const modRaw = typeof s.waveModifier === 'string'
      ? s.waveModifier
      : (s.waveModifier?.label || s.modifierLabel || s.modifier || '');
    if (modRaw && !tierStr.includes(String(modRaw).toUpperCase())) {
      tierStr = `${tierStr} · ${String(modRaw).toUpperCase()}`;
    }
    if (tierStr !== this._lastTierText) {
      this._lastTierText = tierStr;
      this.tierText.setText(tierStr);
    }
    const maxTierW = (this.waveW || 186) - 14;
    this.tierText.setScale(1);
    if (this.tierText.width > maxTierW) {
      this.tierText.setScale(Math.max(0.62, maxTierW / this.tierText.width));
    }
    if (tierCol !== this._lastTierColor) {
      this._lastTierColor = tierCol;
      this.tierText.setColor(tierCol);
    }

    const nextWaveTitle = s.waveLabel ? String(s.waveLabel).toUpperCase() : `WAVE ${String(waveNum).padStart(2, '0')}`;
    if (nextWaveTitle !== this._lastWaveTitle) {
      this._lastWaveTitle = nextWaveTitle;
      this.waveTitleText.setText(nextWaveTitle);
    }

    const intermissionSec = Number(s.intermissionSec || 0);
    const rawEvent = s.waveEventLabel || s.eventLabel || (typeof s.waveEvent === 'string' ? s.waveEvent : s.waveEvent?.label) || '';
    let nextSubText = '';
    let nextSubColor = '#ced4da';
    if (intermissionSec > 0) {
      nextSubText = `NEXT WAVE IN ${Math.ceil(intermissionSec)}...`;
      nextSubColor = COLORS.goldHex;
    } else if (rawEvent) {
      const evUpper = String(rawEvent).toUpperCase();
      nextSubText = remaining > 0 ? `${evUpper} · ${remaining}` : evUpper;
      if (s.waveEventColorHex || s.waveEvent?.colorHex) {
        nextSubColor = s.waveEventColorHex || s.waveEvent.colorHex;
      } else if (evUpper.includes('RECOVERY')) {
        nextSubColor = COLORS.greenHex;
      } else if (evUpper.includes('TOXIC')) {
        nextSubColor = COLORS.toxicHex;
      } else if (evUpper.includes('ENRAGE')) {
        nextSubColor = COLORS.dangerHex;
      } else {
        nextSubColor = COLORS.amberHex;
      }
    } else {
      nextSubText = remaining > 0 ? `${remaining} LEFT` : 'WAVE CLEAR';
      nextSubColor = remaining > 0 ? '#ced4da' : COLORS.greenHex;
    }
    if (nextSubText !== this._lastWaveSubText) {
      this._lastWaveSubText = nextSubText;
      this.waveSubText.setText(nextSubText);
    }
    if (nextSubColor !== this._lastWaveSubColor) {
      this._lastWaveSubColor = nextSubColor;
      this.waveSubText.setColor(nextSubColor);
    }

    // Boss HP bar
    const boss = s.boss;
    if (boss && boss.hp > 0) {
      this.bossContainer.setVisible(true);
      const bRatio = Phaser.Math.Clamp(boss.hp / Math.max(1, boss.maxHp || 1), 0, 1);
      const isEnraged = Boolean(boss.enraged);
      const bColorHex = boss.colorHex || '#ff5252';
      const bColor = Phaser.Display.Color.HexStringToColor(bColorHex).color || COLORS.danger;
      const baseBossName = String(boss.name || 'BOSS').toUpperCase();
      const displayBossName = isEnraged && !baseBossName.includes('[ENRAGED]')
        ? `${baseBossName} [ENRAGED]`
        : baseBossName;

      this.bossNameText.setText(displayBossName);
      this.bossNameText.setColor(isEnraged ? COLORS.goldHex : bColorHex);
      if (this.bossIcon) {
        this.bossIcon.setPosition(-this.bossNameText.width / 2 - 14, -11);
        this.bossIcon.setTint(isEnraged ? COLORS.gold : bColor);
      }

      const barW = this.bossBarW || 320;
      const barH = this.layoutMode === 'touch-landscape' ? 12 : 14;
      const barY = this.layoutMode === 'touch-landscape' ? 2 : 1;
      const panelH = this.bossPanelH || 46;

      // Pulse boss panel border brighter crimson/gold when enraged (dirty-checked!)
      const pulsePhase = isEnraged && !this.reducedEffects
        ? Math.round((Math.sin(this.scene.time.now * 0.012) * 0.5 + 0.5) * 6)
        : 0;
      const panelKey = `${isEnraged ? 1 : 0}:${pulsePhase}:${barW}:${panelH}`;
      if (panelKey !== this._lastBossPanelKey) {
        this._lastBossPanelKey = panelKey;
        const borderCol = isEnraged
          ? (pulsePhase >= 3 ? COLORS.gold : 0xff4d4d)
          : COLORS.danger;
        const borderAlpha = isEnraged
          ? (this.reducedEffects ? 0.96 : 0.8 + (pulsePhase / 6) * 0.2)
          : 0.88;
        drawPanel(
          this.bossBg,
          -barW / 2 - 10,
          -Math.round(panelH / 2),
          barW + 20,
          panelH,
          borderCol,
          8,
          isEnraged ? 0x1e0c0d : 0x140b0e,
          0.94,
          borderAlpha,
          isEnraged ? 2.4 : 1.8
        );
      }

      const bossBarKey = `${Math.round(bRatio * 300)}:${bColor}:${isEnraged ? 1 : 0}:${barW}:${barH}`;
      if (bossBarKey !== this._lastBossBarKey) {
        this._lastBossBarKey = bossBarKey;
        this.bossBarGfx.clear();
        this.bossBarGfx.fillStyle(0x090a0d, 0.96);
        this.bossBarGfx.fillRoundedRect(-barW / 2, barY, barW, barH, 4);
        this.bossBarGfx.fillStyle(isEnraged ? 0xff4d4d : bColor, 0.96);
        this.bossBarGfx.fillRoundedRect(-barW / 2 + 2, barY + 2, Math.max(4, (barW - 4) * bRatio), barH - 4, 3);
        this.bossBarGfx.lineStyle(isEnraged ? 1.4 : 1, isEnraged ? COLORS.gold : bColor, isEnraged ? 0.92 : 0.75);
        this.bossBarGfx.strokeRoundedRect(-barW / 2, barY, barW, barH, 4);
      }

      this.bossHpText.setText(`${Math.ceil(boss.hp)} / ${Math.ceil(boss.maxHp)}`);
    } else {
      this.bossContainer.setVisible(false);
    }

    // Keep portrait rotate tip tucked beneath wave pill (or boss bar when active)
    if (this.rotateTipContainer?.visible) {
      const targetTipY = this.bossContainer.visible ? this._rotateTipBossY : this._rotateTipNormalY;
      if (Math.abs(this.rotateTipContainer.y - targetTipY) > 0.5) {
        this.rotateTipContainer.setY(targetTipY);
        const halfH = 13;
        if (this._rotateTipBounds) {
          this._rotateTipBounds.top = targetTipY - halfH - 4;
          this._rotateTipBounds.bottom = targetTipY + halfH + 4;
        }
      }
    }

    // Top-right mode badge & audio icon
    if (s.shootingMode) {
      this._drawModeBadge(s.shootingMode);
    }
    if (s.muted !== undefined) {
      const wantIcon = s.muted ? 'icon_sound_off' : 'icon_sound_on';
      this.muteBtn.setIcon(wantIcon, s.muted ? COLORS.danger : COLORS.bone);
    }

    // Weapon card
    let weaponObj = s.weapon;
    if (typeof weaponObj === 'string') {
      weaponObj = WEAPONS.find((w) => w.id === weaponObj) || WEAPONS[0];
    }
    if (!weaponObj) {
      weaponObj = WEAPONS.find((w) => w.id === s.activeWeaponId) || WEAPONS[0];
    }

    if (weaponObj) {
      this.weaponNameText.setText(this.compact ? weaponObj.shortName : weaponObj.name);
      if (hasTexture(this.scene, weaponObj.texture)) {
        if (this.weaponIcon.texture.key !== weaponObj.texture) {
          this.weaponIcon.setTexture(weaponObj.texture);
        }
        const targetW = this.compact ? 42 : 58;
        const scale = targetW / Math.max(this.weaponIcon.width, 1);
        this.weaponIcon.setScale(scale);
        this.weaponIcon.setVisible(true);
      }
      const mag = Math.max(0, s.ammoInMag ?? weaponObj.magSize);
      const resStr = weaponObj.infiniteReserve ? '∞' : String(Math.max(0, s.reserveAmmo ?? 0));
      this.ammoText.setText(`${mag} / ${resStr}`);
      this.ammoText.setColor(mag === 0 ? COLORS.dangerHex : mag <= Math.ceil((s.magSize || weaponObj.magSize) * 0.25) ? '#ff8a4c' : COLORS.amberHex);
    }

    // Reload progress bar
    this.reloadBarGfx.clear();
    if (s.isReloading) {
      const pct = Phaser.Math.Clamp(s.reloadProgress ?? 0, 0, 1);
      const rw = (this.cardW || 220) - 16;
      const ry = (this.cardH || 60) - 8;
      this.reloadBarGfx.fillStyle(0x090b0f, 0.95);
      this.reloadBarGfx.fillRoundedRect(8, ry, rw, 5, 2);
      this.reloadBarGfx.fillStyle(COLORS.amber, 0.95);
      this.reloadBarGfx.fillRoundedRect(8, ry, Math.max(4, rw * pct), 5, 2);
      this.reloadLabel.setVisible(true);
    } else {
      this.reloadLabel.setVisible(false);
    }

    // Quick-slots (desktop only)
    if (this.slotsContainer.visible) {
      const unlockedSet = new Set(s.unlockedWeapons || ['pistol']);
      const activeId = s.activeWeaponId || weaponObj?.id || 'pistol';
      for (const slot of this.slotItems) {
        const isUnlocked = unlockedSet.has(slot.id);
        const isActive = slot.id === activeId;
        const slotKey = `${isUnlocked ? 1 : 0}:${isActive ? 1 : 0}`;
        if (slot.lastKey === slotKey) continue;
        slot.lastKey = slotKey;
        slot.bg.clear();
        slot.bg.fillStyle(isActive ? 0x5c3605 : isUnlocked ? 0x151921 : 0x0d0f13, isActive ? 0.96 : isUnlocked ? 0.85 : 0.55);
        slot.bg.fillRoundedRect(-18, -13, 36, 26, 5);
        slot.bg.lineStyle(isActive ? 2 : 1, isActive ? COLORS.amber : isUnlocked ? COLORS.steel : 0x3b4048, isActive ? 1 : 0.7);
        slot.bg.strokeRoundedRect(-18, -13, 36, 26, 5);
        slot.numTxt.setColor(isActive ? '#fff4e0' : isUnlocked ? COLORS.boneHex : '#5c6370');
      }
    }

    // Desktop active ability badge (dirty-checked, hidden on compact touch viewports)
    if (!this.compact && s.ability && typeof s.ability === 'object') {
      this.abilityContainer.setVisible(true);
      const ab = s.ability;
      const abW = this.abilityCardW || 216;
      const abH = this.abilityCardH || 62;
      const accentColor = Number.isFinite(ab.accentColor) ? ab.accentColor : COLORS.cyan;
      const accentHex = typeof ab.accentHex === 'string' && ab.accentHex ? ab.accentHex : COLORS.cyanHex;
      const activeRatio = Math.max(0, Math.min(1, Number(ab.activeRatio) || 0));
      const cooldownRatio = Math.max(0, Math.min(1, Number(ab.cooldownRatio) || 0));
      const cooldownSec = Math.max(0, Number(ab.cooldownSec) || 0);
      const activeSec = Math.max(0, Number(ab.activeSec) || 0);
      const isActive = activeRatio > 0;
      const isCooling = !isActive && (ab.ready === false || cooldownRatio > 0 || cooldownSec > 0);
      const stateTag = isActive ? 'act' : isCooling ? 'cd' : 'rdy';

      const bgKey = `${stateTag}:${accentColor}:${abW}:${abH}`;
      if (bgKey !== this._lastAbilityBgKey) {
        this._lastAbilityBgKey = bgKey;
        const borderCol = isActive ? COLORS.gold : isCooling ? 0x495057 : accentColor;
        const fillCol = isActive ? 0x16202c : isCooling ? 0x101318 : 0x111419;
        drawPanel(this.abilityBg, 0, 0, abW, abH, borderCol, 8, fillCol, 0.92, isCooling ? 0.65 : 0.92, isActive ? 2 : 1.5);
        this.abilityKeyBg.clear();
        this.abilityKeyBg.fillStyle(isCooling ? 0x1b1f27 : 0x182534, 0.95);
        this.abilityKeyBg.fillRoundedRect(10, 8, 40, 15, 4);
        this.abilityKeyBg.lineStyle(1, isActive ? COLORS.gold : isCooling ? 0x5c6370 : accentColor, isCooling ? 0.6 : 0.85);
        this.abilityKeyBg.strokeRoundedRect(10, 8, 40, 15, 4);
      }

      const barPct = isActive ? activeRatio : isCooling ? Math.max(0, 1 - cooldownRatio) : 1;
      const barKey = `${stateTag}:${accentColor}:${Math.round(barPct * 120)}:${abW}`;
      if (barKey !== this._lastAbilityBarKey) {
        this._lastAbilityBarKey = barKey;
        const bw = abW - 20;
        const by = abH - 8;
        this.abilityBarGfx.clear();
        this.abilityBarGfx.fillStyle(0x090b0f, 0.95);
        this.abilityBarGfx.fillRoundedRect(10, by, bw, 4, 2);
        if (barPct > 0.01) {
          this.abilityBarGfx.fillStyle(isActive ? COLORS.gold : accentColor, isCooling ? 0.72 : 0.95);
          this.abilityBarGfx.fillRoundedRect(10, by, Math.max(4, bw * barPct), 4, 2);
        }
      }

      const keyStr = String(ab.keyLabel || 'SPACE').toUpperCase().slice(0, 6);
      const classStr = String(ab.archetypeName || ab.className || '').toUpperCase().slice(0, 18);
      const abName = String(ab.name || ab.label || ab.abilityName || ab.shortName || 'SKILL').toUpperCase().slice(0, 18);
      const passiveRaw = String(ab.passiveSummary || ab.passiveLabel || ab.passive || '').trim();
      const passiveStr = passiveRaw.length > 30 ? `${passiveRaw.slice(0, 29)}…` : passiveRaw;
      const waveExhausted = Boolean(ab.waveExhausted);
      const statusStr = isActive
        ? (activeSec > 0 ? `ON ${Math.ceil(activeSec)}s` : 'ACTIVE')
        : isCooling
          ? (cooldownSec > 0 ? `${Math.ceil(cooldownSec)}s` : (waveExhausted ? 'USED' : 'WAIT'))
          : 'READY';

      const txtKey = `${keyStr}|${classStr}|${abName}|${passiveStr}|${statusStr}|${stateTag}|${accentHex}`;
      if (txtKey !== this._lastAbilityTextKey) {
        this._lastAbilityTextKey = txtKey;
        this.abilityKeyText.setText(keyStr).setColor(isActive ? COLORS.goldHex : isCooling ? '#868e96' : accentHex);
        this.abilityClassText.setText(classStr);
        this.abilityNameText.setText(abName).setColor(isActive ? '#ffffff' : isCooling ? '#adb5bd' : accentHex);
        this.abilityStatusText.setText(statusStr).setColor(isActive ? COLORS.goldHex : isCooling ? '#868e96' : accentHex);
        this.abilityNameText.setScale(1);
        const maxNameW = Math.max(48, abW - 28 - this.abilityStatusText.width);
        if (this.abilityNameText.width > maxNameW) {
          this.abilityNameText.setScale(Math.max(0.72, maxNameW / this.abilityNameText.width));
        }
        this.abilityPassiveText.setText(passiveStr);
      }
    } else if (this.abilityContainer?.visible) {
      this.abilityContainer.setVisible(false);
    }

    // Buff pills (dirty-checked to avoid per-frame Graphics.clear() churn)
    const buffs = s.buffs || {};
    const compactBuff = this._buffCompact;
    const bgKey = compactBuff ? 'c' : 'n';
    let idx = 0;
    for (const key of ['damage', 'speed', 'shield']) {
      const node = this.buffNodes[key];
      const rem = Number(buffs[key] || 0);
      if (rem > 0) {
        node.container.setVisible(true);
        const targetY = this._buffStackDown ? idx * this._buffStep : -idx * this._buffStep;
        if (node.container.y !== targetY) node.container.setPosition(0, targetY);

        if (node.lastBgKey !== bgKey) {
          node.lastBgKey = bgKey;
          if (compactBuff) {
            drawPanel(node.bg, -48, -12, 98, 24, node.def.color, 6, 0x111419, 0.9, 0.85, 1.3);
            if (node.icon) node.icon.setDisplaySize(14, 14).setPosition(-33, -1);
            node.label.setPosition(node.icon ? -20 : -40, -2).setFontSize('10px');
            node.secText.setPosition(42, -2).setFontSize('10px');
          } else {
            drawPanel(node.bg, -48, -14, 102, 28, node.def.color, 6, 0x111419, 0.9, 0.85, 1.4);
            if (node.icon) node.icon.setDisplaySize(16, 16).setPosition(-32, 0);
            node.label.setPosition(node.icon ? -18 : -40, -3).setFontSize('11px');
            node.secText.setPosition(44, -3).setFontSize('11px');
          }
        }

        const pct = Phaser.Math.Clamp(rem / node.maxDuration, 0, 1);
        const barKey = `${bgKey}:${Math.round(pct * 100)}`;
        if (node.lastBarKey !== barKey) {
          node.lastBarKey = barKey;
          node.bar.clear();
          node.bar.fillStyle(node.def.color, 0.9);
          if (compactBuff) {
            node.bar.fillRoundedRect(-44, 7, Math.max(2, 90 * pct), 3, 1.5);
          } else {
            node.bar.fillRoundedRect(-44, 8, Math.max(2, 94 * pct), 3, 1.5);
          }
        }

        const secLabel = `${Math.ceil(rem / 1000)}s`;
        if (node.lastSecText !== secLabel) {
          node.lastSecText = secLabel;
          node.secText.setText(secLabel);
        }
        idx++;
      } else {
        node.container.setVisible(false);
      }
    }

    // Damage flash & low-HP edge vignette
    this.damageFlashAlpha = Math.max(0, this.damageFlashAlpha - 0.032);
    const lowHpPulse = hpRatio > 0 && hpRatio <= 0.3
      ? (this.reducedEffects ? 0.14 : 0.14 + Math.sin(this.scene.time.now * 0.008) * 0.09)
      : 0;
    const edgeAlpha = Math.min(0.65, this.damageFlashAlpha + lowHpPulse);

    this.vignetteGfx.clear();
    if (edgeAlpha > 0.01) {
      const w = this.vpWidth || this.scene.scale.width;
      const h = this.vpHeight || this.scene.scale.height;
      this.vignetteGfx.lineStyle(32, COLORS.blood, edgeAlpha);
      this.vignetteGfx.strokeRect(0, 0, w, h);
      this.vignetteGfx.lineStyle(64, COLORS.blood, edgeAlpha * 0.35);
      this.vignetteGfx.strokeRect(0, 0, w, h);
    }
  }

  // Screen-space check so clicking HUD buttons, weapon card, quick-slots, or rotate tip
  // never fires a weapon or activates a joystick.
  isPointOverControls(sx, sy) {
    // Top-right cluster: mode badge + mute + pause (all 3 layouts)
    if (this._trBounds) {
      const b = this._trBounds;
      if (sx >= b.left && sx <= b.right && sy >= b.top && sy <= b.bottom) {
        return true;
      }
    } else {
      const w = this.vpWidth || this.scene.scale.width;
      const pad = this.compact ? 10 : 16;
      const modeW = this.modeW || 78;
      if (sx >= w - pad - 92 - modeW - 4 && sx <= w && sy >= 0 && sy <= pad + 44) {
        return true;
      }
    }

    // Weapon card (all 3 layouts) + desktop quick-slots [1]-[5]
    if (this._blBounds) {
      const b = this._blBounds;
      if (sx >= b.left && sx <= b.right && sy >= b.top && sy <= b.bottom) {
        return true;
      }
    } else if (this.blContainer && this.slotsContainer) {
      const cardW = this.cardW || 234;
      const cardH = this.cardH || 62;
      const blX = this.blContainer.x;
      const blY = this.blContainer.y;
      const slotsTop = this.slotsContainer.visible ? blY - 38 : blY;
      if (sx >= blX - 4 && sx <= blX + (this.slotsContainer.visible ? Math.max(cardW, 214) : cardW) + 4 && sy >= slotsTop && sy <= blY + cardH + 4) {
        return true;
      }
    }

    // Desktop active ability badge
    if (this.abilityContainer?.visible && this._abilityBounds) {
      const b = this._abilityBounds;
      if (sx >= b.left && sx <= b.right && sy >= b.top && sy <= b.bottom) {
        return true;
      }
    }

    // Dismissible rotate-to-landscape tip pill (touch portrait)
    if (this.rotateTipContainer?.visible && this._rotateTipBounds) {
      const b = this._rotateTipBounds;
      if (sx >= b.left && sx <= b.right && sy >= b.top && sy <= b.bottom) {
        return true;
      }
    }

    return false;
  }

  destroy() {
    if (this._bannerTimer) {
      this._bannerTimer.remove(false);
      this._bannerTimer = null;
    }
    this.vignetteGfx.destroy();
    this.root.destroy(true);
  }
}
