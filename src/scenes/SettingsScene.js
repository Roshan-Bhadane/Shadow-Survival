import { COLORS, FONTS } from '../config.js';
import {
  createButton,
  createIconButton,
  drawHorrorBackdrop,
  drawPanel,
  isCompactViewport,
  playSfx,
  showToast
} from '../ui/MenuUI.js';

export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('SettingsScene');
    this.backdrop = null;
    this.content = null;
    this.returnTo = 'MainMenuScene';
    this.resetStep = 0; // 0 idle, 1 inline confirm modal open
    this._sliderCleanups = [];
  }

  init(data = {}) {
    this.returnTo = data?.returnTo || 'MainMenuScene';
    this.resetStep = 0;
  }

  create() {
    this.saveManager = this.registry.get('saveManager');
    this.audioManager = this.registry.get('audioManager');

    this._buildUI();

    this._onResize = () => this._buildUI();
    this.scale.on('resize', this._onResize);

    this.events.once('shutdown', () => {
      this._clearSliderListeners();
      this.scale.off('resize', this._onResize);
      if (this.backdrop) {
        this.backdrop.destroy();
        this.backdrop = null;
      }
    });
  }

  _clearSliderListeners() {
    for (const fn of this._sliderCleanups) fn();
    this._sliderCleanups = [];
  }

  _updateSettings(partial) {
    if (!this.saveManager) return;
    this.saveManager.updateSettings(partial);
    if (this.audioManager) {
      if (typeof this.audioManager.applyVolumes === 'function') {
        this.audioManager.applyVolumes();
      }
      if (typeof this.audioManager.refreshMusicState === 'function') {
        this.audioManager.refreshMusicState();
      }
    }
  }

  _createSlider(container, x, y, width, min, max, value, label, formatFn, onChange) {
    const rowH = 54;
    const rowGfx = this.add.graphics();
    drawPanel(rowGfx, x, y, width, rowH, 0x3b4048, 8, 0x0b0e13, 0.9, 0.65, 1);
    container.add(rowGfx);

    const lbl = this.add.text(x + 16, y + 10, label, {
      fontFamily: FONTS.display,
      fontSize: '14px',
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: 1
    }).setOrigin(0, 0);

    const valTxt = this.add.text(x + width - 16, y + 10, formatFn(value), {
      fontFamily: FONTS.display,
      fontSize: '14px',
      fontStyle: 'bold',
      color: COLORS.amberHex
    }).setOrigin(1, 0);
    container.add([lbl, valTxt]);

    const trackX = x + 18;
    const trackW = width - 36;
    const trackY = y + 36;
    const trackGfx = this.add.graphics();
    const knob = this.add.circle(trackX, trackY, 9, COLORS.amber, 1);
    knob.setStrokeStyle(2, 0xffffff, 0.9);
    container.add([trackGfx, knob]);

    let curVal = value;
    const render = (v) => {
      const ratio = Phaser.Math.Clamp((v - min) / (max - min), 0, 1);
      trackGfx.clear();
      trackGfx.fillStyle(0x252a33, 1);
      trackGfx.fillRoundedRect(trackX, trackY - 4, trackW, 8, 4);
      trackGfx.fillStyle(COLORS.amber, 0.95);
      trackGfx.fillRoundedRect(trackX, trackY - 4, Math.max(4, trackW * ratio), 8, 4);
      knob.x = trackX + trackW * ratio;
      valTxt.setText(formatFn(v));
    };
    render(curVal);

    const hit = this.add.zone(trackX + trackW / 2, trackY, trackW + 18, 28).setInteractive({ useHandCursor: true });
    container.add(hit);

    let dragging = false;
    const applyPointer = (p) => {
      const localX = p.x - container.x;
      const ratio = Phaser.Math.Clamp((localX - trackX) / trackW, 0, 1);
      curVal = min + ratio * (max - min);
      render(curVal);
      onChange(curVal);
    };

    const onDown = (p) => {
      dragging = true;
      applyPointer(p);
    };
    const onMove = (p) => {
      if (dragging && p.isDown) applyPointer(p);
    };
    const onUp = () => {
      if (dragging) {
        dragging = false;
        playSfx(this, 'button_click');
      }
    };
    hit.on('pointerdown', onDown);
    this.input.on('pointermove', onMove);
    this.input.on('pointerup', onUp);
    this._sliderCleanups.push(() => {
      this.input.off('pointermove', onMove);
      this.input.off('pointerup', onUp);
    });
  }

  _buildUI() {
    this._clearSliderListeners();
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
    const settings = this.saveManager?.getSettings?.() || {
      musicEnabled: true,
      sfxEnabled: true,
      musicVolume: 0.45,
      sfxVolume: 0.72,
      shootingMode: 'manual',
      aimSensitivity: 1.0,
      reducedEffects: false
    };

    this.backdrop = drawHorrorBackdrop(this, width, height, {
      accentColor: COLORS.steel,
      secondaryColor: COLORS.amber
    });

    this.content = this.add.container(0, 0);

    // Header
    const headerH = compact ? 64 : 74;
    const headerGfx = this.add.graphics();
    headerGfx.fillStyle(0x0b0d12, 0.94);
    headerGfx.fillRect(0, 0, width, headerH);
    headerGfx.fillStyle(COLORS.steel, 0.5);
    headerGfx.fillRect(0, headerH - 2, width, 2);
    this.content.add(headerGfx);

    const backBtn = createIconButton(this, {
      x: compact ? 30 : 38,
      y: headerH / 2,
      size: compact ? 38 : 42,
      icon: 'icon_arrow_left',
      glyph: '<',
      onClick: () => this.scene.start(this.returnTo)
    });
    this.content.add(backBtn);

    const title = this.add.text(width / 2, headerH / 2, 'SETTINGS', {
      fontFamily: FONTS.display,
      fontSize: compact ? '22px' : '28px',
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: 3
    }).setOrigin(0.5);
    this.content.add(title);

    // Main settings panel
    const panelW = Math.min(width - 28, 560);
    const panelH = Math.min(height - headerH - 28, 590);
    const panelX = width / 2 - panelW / 2;
    const panelY = headerH + Math.max(14, (height - headerH - panelH) / 2);

    const panel = this.add.container(panelX, panelY);
    const bg = this.add.graphics();
    drawPanel(bg, 0, 0, panelW, panelH, COLORS.steel, 10, 0x111419, 0.94, 0.72, 1.5);
    panel.add(bg);

    const pad = 20;
    const innerW = panelW - pad * 2;
    let y = 20;

    // Row 1: Music On/Off + SFX On/Off
    const halfGap = 12;
    const halfW = Math.floor((innerW - halfGap) / 2);
    const musicToggle = createButton(this, {
      x: pad + halfW / 2,
      y: y + 22,
      width: halfW,
      height: 44,
      label: `MUSIC: ${settings.musicEnabled ? 'ON' : 'OFF'}`,
      icon: settings.musicEnabled ? 'icon_sound_on' : 'icon_sound_off',
      variant: settings.musicEnabled ? 'success' : 'ghost',
      fontSize: 14,
      onClick: () => {
        this._updateSettings({ musicEnabled: !settings.musicEnabled });
        this._buildUI();
      }
    });

    const sfxToggle = createButton(this, {
      x: pad + halfW + halfGap + halfW / 2,
      y: y + 22,
      width: halfW,
      height: 44,
      label: `SFX: ${settings.sfxEnabled ? 'ON' : 'OFF'}`,
      icon: settings.sfxEnabled ? 'icon_sound_on' : 'icon_sound_off',
      variant: settings.sfxEnabled ? 'success' : 'ghost',
      fontSize: 14,
      onClick: () => {
        this._updateSettings({ sfxEnabled: !settings.sfxEnabled });
        this._buildUI();
      }
    });
    panel.add([musicToggle, sfxToggle]);
    y += 58;

    // Sliders
    this._createSlider(
      panel,
      pad,
      y,
      innerW,
      0,
      1,
      settings.musicVolume,
      'MUSIC VOLUME',
      (v) => `${Math.round(v * 100)}%`,
      (v) => this._updateSettings({ musicVolume: v })
    );
    y += 66;

    this._createSlider(
      panel,
      pad,
      y,
      innerW,
      0,
      1,
      settings.sfxVolume,
      'SFX VOLUME',
      (v) => `${Math.round(v * 100)}%`,
      (v) => this._updateSettings({ sfxVolume: v })
    );
    y += 68;

    // Shooting mode selector
    const modeLbl = this.add.text(pad, y, 'SHOOTING MODE', {
      fontFamily: FONTS.display,
      fontSize: '13px',
      fontStyle: 'bold',
      color: COLORS.steelHex,
      letterSpacing: 1.5
    }).setOrigin(0, 0);
    panel.add(modeLbl);
    y += 22;

    const manualBtn = createButton(this, {
      x: pad + halfW / 2,
      y: y + 22,
      width: halfW,
      height: 44,
      label: 'MANUAL AIM',
      icon: 'icon_gun',
      variant: settings.shootingMode === 'manual' ? 'amber' : 'secondary',
      selected: settings.shootingMode === 'manual',
      fontSize: 14,
      onClick: () => {
        this._updateSettings({ shootingMode: 'manual' });
        this._buildUI();
      }
    });
    const autoBtn = createButton(this, {
      x: pad + halfW + halfGap + halfW / 2,
      y: y + 22,
      width: halfW,
      height: 44,
      label: 'AUTO FIRE',
      icon: 'icon_play',
      variant: settings.shootingMode === 'auto' ? 'success' : 'secondary',
      selected: settings.shootingMode === 'auto',
      fontSize: 14,
      onClick: () => {
        this._updateSettings({ shootingMode: 'auto' });
        this._buildUI();
      }
    });
    panel.add([manualBtn, autoBtn]);
    y += 58;

    // Aim Sensitivity slider
    this._createSlider(
      panel,
      pad,
      y,
      innerW,
      0.4,
      2.0,
      settings.aimSensitivity,
      'AIM SENSITIVITY',
      (v) => `${v.toFixed(1)}x`,
      (v) => this._updateSettings({ aimSensitivity: v })
    );
    y += 68;

    // Reduced Visual Effects toggle
    const fxBtn = createButton(this, {
      x: panelW / 2,
      y: y + 22,
      width: innerW,
      height: 44,
      label: `REDUCED VISUAL EFFECTS: ${settings.reducedEffects ? 'ON' : 'OFF'}`,
      sublabel: settings.reducedEffects ? 'Disables heavy shakes, embers, and flashing' : 'Full dark horror atmosphere & effects',
      variant: settings.reducedEffects ? 'amber' : 'secondary',
      fontSize: 14,
      subFontSize: 10,
      onClick: () => {
        this._updateSettings({ reducedEffects: !settings.reducedEffects });
        this._buildUI();
      }
    });
    panel.add(fxBtn);
    y += 62;

    // Reset progress button (triggers inline 2-step confirmation modal)
    const resetBtn = createButton(this, {
      x: panelW / 2,
      y: Math.min(panelH - 36, y + 24),
      width: innerW,
      height: 42,
      label: 'RESET ALL PROGRESS',
      icon: 'icon_skull',
      variant: 'danger',
      fontSize: 14,
      onClick: () => {
        this.resetStep = 1;
        this._buildUI();
      }
    });
    panel.add(resetBtn);

    this.content.add(panel);

    // Inline 2-step reset confirmation modal
    if (this.resetStep === 1) {
      const dim = this.add.rectangle(width / 2, height / 2, width, height, 0x050608, 0.78).setInteractive();
      this.content.add(dim);

      const mW = Math.min(width - 40, 390);
      const mH = 210;
      const modal = this.add.container(width / 2, height / 2);
      const mBg = this.add.graphics();
      drawPanel(mBg, -mW / 2, -mH / 2, mW, mH, COLORS.danger, 10, 0x180e10, 0.98, 0.95, 2);
      modal.add(mBg);

      const mTitle = this.add.text(0, -mH / 2 + 30, 'RESET PROGRESS?', {
        fontFamily: FONTS.display,
        fontSize: '24px',
        fontStyle: 'bold',
        color: COLORS.dangerHex,
        letterSpacing: 2
      }).setOrigin(0.5);
      const mBody = this.add.text(0, -14, 'This permanently wipes coins, unlocked weapons, upgrades, missions, and awards.\nSettings are preserved.', {
        fontFamily: FONTS.body,
        fontSize: '12px',
        color: COLORS.boneHex,
        align: 'center',
        wordWrap: { width: mW - 40 }
      }).setOrigin(0.5);
      modal.add([mTitle, mBody]);

      const btnW = Math.floor((mW - 52) / 2);
      const cancelBtn = createButton(this, {
        x: -btnW / 2 - 6,
        y: mH / 2 - 38,
        width: btnW,
        height: 40,
        label: 'CANCEL',
        variant: 'secondary',
        fontSize: 14,
        onClick: () => {
          this.resetStep = 0;
          this._buildUI();
        }
      });
      const confirmBtn = createButton(this, {
        x: btnW / 2 + 6,
        y: mH / 2 - 38,
        width: btnW,
        height: 40,
        label: 'YES, RESET',
        variant: 'danger',
        fontSize: 14,
        onClick: () => {
          if (this.saveManager) this.saveManager.resetProgress();
          this.resetStep = 0;
          this._buildUI();
          showToast(this, 'PROGRESS RESET', COLORS.dangerHex);
        }
      });
      modal.add([cancelBtn, confirmBtn]);
      this.content.add(modal);
    }
  }
}

export default SettingsScene;
