import { COLORS, FONTS, PICKUPS, WEAPONS } from '../config.js';
import {
  createIconButton,
  drawPanel,
  formatNumber,
  hasTexture,
  isCompactViewport,
  isTouchDevice
} from './MenuUI.js';

/**
 * Non-blocking dark survival HUD pinned to viewport coordinates.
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

    this.root = scene.add.container(0, 0);
    this.root.setScrollFactor(0);
    this.root.setDepth(200);

    // Damage / low-HP screen-edge vignette (drawn below interactive widgets)
    this.vignetteGfx = scene.add.graphics();
    this.vignetteGfx.setScrollFactor(0);
    this.vignetteGfx.setDepth(195);

    this._buildTopLeft();
    this._buildTopCenter();
    this._buildTopRight();
    this._buildBottomLeft();
    this._buildBottomRight();
    this._buildBanner();

    this.resize(scene.scale.width, scene.scale.height);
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

    this.waveTitleText = this.scene.add.text(0, -8, 'WAVE 01', {
      fontFamily: FONTS.display,
      fontSize: '17px',
      fontStyle: 'bold',
      color: COLORS.amberHex,
      letterSpacing: 1.5
    }).setOrigin(0.5);
    this.waveSubText = this.scene.add.text(0, 11, '0 LEFT', {
      fontFamily: FONTS.body,
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#ced4da'
    }).setOrigin(0.5);
    this.tcContainer.add([this.waveTitleText, this.waveSubText]);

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

  _buildTopRight() {
    this.trContainer = this.scene.add.container(0, 0);

    // Shooting mode badge (MANUAL / AUTO) — clickable toggle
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
    this.modeHit = this.scene.add.zone(0, 0, 78, 36).setScrollFactor(0).setInteractive({ useHandCursor: true });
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
      size: 38,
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
      size: 38,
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
      this.buffNodes[def.key] = { container: c, bg, bar, secText, def, maxDuration: PICKUPS[def.key]?.durationMs || 10000 };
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
    this.scene.tweens.killTweensOf(this.bannerContainer);

    const w = Math.min(this.scene.scale.width - 36, 420);
    const h = subtitle ? 74 : 52;
    const borderCol = Phaser.Display.Color.HexStringToColor(colorHex).color || COLORS.amber;

    this.bannerBg.clear();
    this.bannerBg.fillStyle(0x0b0d12, 0.88);
    this.bannerBg.fillRoundedRect(-w / 2, -h / 2, w, h, 8);
    this.bannerBg.fillStyle(borderCol, 0.92);
    this.bannerBg.fillRect(-w / 2 + 12, -h / 2, w - 24, 3);
    this.bannerBg.fillRect(-w / 2 + 12, h / 2 - 3, w - 24, 3);

    this.bannerTitle.setText(String(title).toUpperCase());
    this.bannerTitle.setColor(colorHex);
    this.bannerTitle.setY(subtitle ? -10 : 0);
    this.bannerSub.setText(subtitle ? String(subtitle).toUpperCase() : '');
    this.bannerSub.setVisible(Boolean(subtitle));

    this.bannerContainer.setPosition(this.scene.scale.width / 2, Math.max(132, this.scene.scale.height * 0.24));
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
        this.scene.time.delayedCall(durationMs, () => {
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
    this.compact = isCompactViewport(width, height);
    const touch = isTouchDevice(this.scene) || this.compact;
    const pad = this.compact ? 10 : 16;

    // Top-left panel
    this.tlContainer.setPosition(pad, pad);
    this.hpBarW = this.compact ? Math.min(140, Math.floor(width * 0.36)) : 196;
    this.hpBarH = this.compact ? 18 : 22;

    const pillH = 24;
    const pillY = this.hpBarH + 14;
    const pillW = Math.floor((this.hpBarW - 6) / 2);

    drawPanel(this.tlBg, 0, 0, this.hpBarW + 12, pillY + pillH + 7, COLORS.steel, 8, 0x111419, 0.88, 0.6, 1.2);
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

    // Top-center wave pill
    const waveW = this.compact ? 116 : 154;
    const waveH = this.compact ? 42 : 48;
    const tcY = this.compact ? pad + waveH / 2 + 64 : pad + waveH / 2;
    this.tcContainer.setPosition(width / 2, tcY);
    drawPanel(this.waveBg, -waveW / 2, -waveH / 2, waveW, waveH, COLORS.amber, 8, 0x111419, 0.88, 0.72, 1.5);
    this.waveTitleText.setFontSize(this.compact ? '15px' : '18px');
    this.waveTitleText.setY(this.compact ? -7 : -8);
    this.waveSubText.setY(this.compact ? 10 : 11);

    // Boss HP bar beneath wave indicator
    this.bossBarW = Math.min(width - 36, this.compact ? 290 : 380);
    this.bossContainer.setPosition(0, waveH / 2 + 30);
    drawPanel(this.bossBg, -this.bossBarW / 2 - 10, -24, this.bossBarW + 20, 46, COLORS.danger, 8, 0x140b0e, 0.92, 0.88, 1.8);

    // Top-right controls
    this.trContainer.setPosition(width - pad, pad);
    this.pauseBtn.setPosition(-19, 19);
    this.muteBtn.setPosition(-63, 19);
    const modeW = this.compact ? 66 : 78;
    this.modeW = modeW;
    this.modeContainer.setPosition(-88 - modeW / 2, 19);
    this.modeHit.setSize(modeW, 38);
    this._drawModeBadge(this.lastState.shootingMode || 'manual');

    // Bottom-left weapon card (shifted higher on touch/mobile so joystick never overlaps)
    const cardW = this.compact ? Math.min(182, Math.floor(width * 0.48)) : 234;
    const cardH = this.compact ? 54 : 62;
    this.cardW = cardW;
    this.cardH = cardH;
    const slotsVisible = !touch;
    this.slotsContainer.setVisible(slotsVisible);
    const blY = touch
      ? height - (this.compact ? 166 : 186) - cardH
      : height - pad - cardH;
    this.blContainer.setPosition(pad, Math.max(120, blY));

    drawPanel(this.weaponBg, 0, 0, cardW, cardH, COLORS.steel, 8, 0x111419, 0.9, 0.72, 1.5);
    this.weaponIcon.setPosition(this.compact ? 32 : 42, cardH / 2);
    this.weaponNameText.setPosition(this.compact ? 58 : 78, 16);
    this.weaponNameText.setFontSize(this.compact ? '11px' : '13px');
    this.ammoText.setPosition(cardW - 12, cardH / 2 + 6);
    this.ammoText.setFontSize(this.compact ? '16px' : '21px');
    this.reloadLabel.setPosition(cardW / 2, cardH - 13);

    this.slotsContainer.setPosition(18, -22);

    // Bottom-right buff stack
    const brY = touch ? height - (this.compact ? 196 : 210) : height - pad - 20;
    this.brContainer.setPosition(width - pad - 56, brY);

    // Re-render dynamic portions with cached state
    if (Object.keys(this.lastState).length > 0) {
      this.update(this.lastState);
    }
  }

  _drawModeBadge(mode) {
    const isAuto = String(mode).toLowerCase() === 'auto';
    const w = this.modeW || 78;
    drawPanel(this.modeBg, -w / 2, -19, w, 38, isAuto ? COLORS.green : COLORS.amber, 8, isAuto ? 0x102418 : 0x1c160f, 0.9, 0.8, 1.5);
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
    this.hpText.setText(hasShield ? `${hp}/${maxHp} SHD` : `${hp} / ${maxHp}`);

    // Coins & kills
    this.coinsText.setText(formatNumber(s.coins ?? 0));
    this.killsText.setText(formatNumber(s.kills ?? 0));

    // Wave info
    const waveNum = Math.max(1, s.wave ?? 1);
    const remaining = s.enemiesRemaining ?? s.zombiesRemaining ?? 0;
    this.waveTitleText.setText(s.waveLabel ? String(s.waveLabel).toUpperCase() : `WAVE ${String(waveNum).padStart(2, '0')}`);
    this.waveSubText.setText(remaining > 0 ? `${remaining} INFECTED LEFT` : 'WAVE CLEAR');
    this.waveSubText.setColor(remaining > 0 ? '#ced4da' : COLORS.greenHex);

    // Boss HP bar
    const boss = s.boss;
    if (boss && boss.hp > 0) {
      this.bossContainer.setVisible(true);
      const bRatio = Phaser.Math.Clamp(boss.hp / Math.max(1, boss.maxHp || 1), 0, 1);
      const bColorHex = boss.colorHex || '#ff5252';
      const bColor = Phaser.Display.Color.HexStringToColor(bColorHex).color || COLORS.danger;

      this.bossNameText.setText(String(boss.name || 'BOSS').toUpperCase());
      this.bossNameText.setColor(bColorHex);
      if (this.bossIcon) {
        this.bossIcon.setPosition(-this.bossNameText.width / 2 - 14, -11);
        this.bossIcon.setTint(bColor);
      }

      const barW = this.bossBarW || 320;
      const barH = 14;
      this.bossBarGfx.clear();
      this.bossBarGfx.fillStyle(0x090a0d, 0.96);
      this.bossBarGfx.fillRoundedRect(-barW / 2, 1, barW, barH, 4);
      this.bossBarGfx.fillStyle(bColor, 0.95);
      this.bossBarGfx.fillRoundedRect(-barW / 2 + 2, 3, Math.max(4, (barW - 4) * bRatio), barH - 4, 3);
      this.bossBarGfx.lineStyle(1, bColor, 0.75);
      this.bossBarGfx.strokeRoundedRect(-barW / 2, 1, barW, barH, 4);

      this.bossHpText.setText(`${Math.ceil(boss.hp)} / ${Math.ceil(boss.maxHp)}`);
    } else {
      this.bossContainer.setVisible(false);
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

    // Quick-slots
    const unlockedSet = new Set(s.unlockedWeapons || ['pistol']);
    const activeId = s.activeWeaponId || weaponObj?.id || 'pistol';
    for (const slot of this.slotItems) {
      const isUnlocked = unlockedSet.has(slot.id);
      const isActive = slot.id === activeId;
      slot.bg.clear();
      slot.bg.fillStyle(isActive ? 0x5c3605 : isUnlocked ? 0x151921 : 0x0d0f13, isActive ? 0.96 : isUnlocked ? 0.85 : 0.55);
      slot.bg.fillRoundedRect(-18, -13, 36, 26, 5);
      slot.bg.lineStyle(isActive ? 2 : 1, isActive ? COLORS.amber : isUnlocked ? COLORS.steel : 0x3b4048, isActive ? 1 : 0.7);
      slot.bg.strokeRoundedRect(-18, -13, 36, 26, 5);
      slot.numTxt.setColor(isActive ? '#fff4e0' : isUnlocked ? COLORS.boneHex : '#5c6370');
    }

    // Buff pills
    const buffs = s.buffs || {};
    let idx = 0;
    for (const key of ['damage', 'speed', 'shield']) {
      const node = this.buffNodes[key];
      const rem = Number(buffs[key] || 0);
      if (rem > 0) {
        node.container.setVisible(true);
        node.container.setPosition(0, -idx * 34);
        drawPanel(node.bg, -48, -14, 102, 28, node.def.color, 6, 0x111419, 0.9, 0.85, 1.4);
        const pct = Phaser.Math.Clamp(rem / node.maxDuration, 0, 1);
        node.bar.clear();
        node.bar.fillStyle(node.def.color, 0.9);
        node.bar.fillRoundedRect(-44, 8, Math.max(2, 94 * pct), 3, 1.5);
        node.secText.setText(`${Math.ceil(rem / 1000)}s`);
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

  // Screen-space check so clicking HUD buttons or weapon quick-slots never fires a weapon.
  isPointOverControls(sx, sy) {
    const w = this.vpWidth || this.scene.scale.width;
    const h = this.vpHeight || this.scene.scale.height;
    const pad = this.compact ? 10 : 16;
    const modeW = this.modeW || 78;

    // Top-right cluster: mode badge + mute + pause
    const trLeft = w - pad - 88 - modeW - 6;
    if (sx >= trLeft && sx <= w && sy >= 0 && sy <= pad + 44) {
      return true;
    }

    // Bottom-left weapon card + desktop quick-slots [1]-[5]
    if (this.blContainer && this.slotsContainer) {
      const cardW = this.cardW || 234;
      const cardH = this.cardH || 62;
      const blX = this.blContainer.x;
      const blY = this.blContainer.y;
      const slotsTop = this.slotsContainer.visible ? blY - 38 : blY;
      if (sx >= blX - 4 && sx <= blX + Math.max(cardW, 214) + 4 && sy >= slotsTop && sy <= blY + cardH + 4) {
        return true;
      }
    }

    return false;
  }

  destroy() {
    this.vignetteGfx.destroy();
    this.root.destroy(true);
  }
}
