import { COLORS, FONTS } from '../config.js';
import { computeSettingsLayout } from '../utils/mobileLayout.js';
import {
  exitFullscreen,
  isFullscreenActive,
  isFullscreenSupported,
  requestImmersiveFullscreen
} from '../utils/mobileViewport.js';
import {
  INSTALL_GUIDE_NOTE,
  INSTALL_GUIDE_STEPS,
  applyServiceWorkerUpdate,
  canPromptInstall,
  getUpdateReady,
  isStandaloneMode,
  promptInstall,
  subscribeInstallState
} from '../utils/pwa.js';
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
    this.resetStep = 0; // 0 idle, 1 reset confirm modal, 2 install guide modal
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

    this._unsubPwa = subscribeInstallState(() => {
      if (this.scene?.isActive?.()) this._buildUI();
    });

    this.events.once('shutdown', () => {
      this._clearSliderListeners();
      this.scale.off('resize', this._onResize);
      if (this._unsubPwa) {
        this._unsubPwa();
        this._unsubPwa = null;
      }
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

  _createSlider(container, x, y, width, min, max, value, label, formatFn, onChange, rowH = 54) {
    const rowGfx = this.add.graphics();
    drawPanel(rowGfx, x, y, width, rowH, 0x3b4048, 8, 0x0b0e13, 0.9, 0.65, 1);
    container.add(rowGfx);

    const lbl = this.add.text(x + 16, y + 9, label, {
      fontFamily: FONTS.display,
      fontSize: '14px',
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: 1
    }).setOrigin(0, 0);

    const valTxt = this.add.text(x + width - 16, y + 9, formatFn(value), {
      fontFamily: FONTS.display,
      fontSize: '14px',
      fontStyle: 'bold',
      color: COLORS.amberHex
    }).setOrigin(1, 0);
    container.add([lbl, valTxt]);

    const trackX = x + 18;
    const trackW = width - 36;
    const trackY = y + Math.round(rowH * 0.68);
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

    const sl = computeSettingsLayout(width, height);
    const headerH = sl.headerH;
    const headerGfx = this.add.graphics();
    headerGfx.fillStyle(0x0b0d12, 0.94);
    headerGfx.fillRect(0, 0, width, headerH);
    headerGfx.fillStyle(COLORS.steel, 0.5);
    headerGfx.fillRect(0, headerH - 2, width, 2);
    this.content.add(headerGfx);

    const backBtn = createIconButton(this, {
      x: compact ? 30 : 38,
      y: headerH / 2,
      size: compact ? 40 : 42,
      icon: 'icon_arrow_left',
      glyph: '<',
      onClick: () => this.scene.start(this.returnTo)
    });
    this.content.add(backBtn);

    const title = this.add.text(width / 2, headerH / 2, 'SETTINGS', {
      fontFamily: FONTS.display,
      fontSize: sl.mode === 'landscape-2col' ? '20px' : compact ? '22px' : '28px',
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: 3
    }).setOrigin(0.5);
    this.content.add(title);

    // Main settings panel (2-column compact landscape on 844×390 / 915×412, single-column otherwise)
    const { panelX, panelY, panelW, panelH } = sl;

    const panel = this.add.container(panelX, panelY);
    const bg = this.add.graphics();
    drawPanel(bg, 0, 0, panelW, panelH, COLORS.steel, 10, 0x111419, 0.94, 0.72, 1.5);
    if (sl.dividerY !== null) {
      bg.lineStyle(1, 0x3b4048, 0.65);
      bg.lineBetween(sl.padX, sl.dividerY, panelW - sl.padX, sl.dividerY);
      bg.lineBetween(panelW / 2, 14, panelW / 2, sl.dividerY - 12);
    }
    panel.add(bg);

    const isTwoCol = sl.mode === 'landscape-2col';
    const musicToggle = createButton(this, {
      x: sl.musicToggle.x + sl.musicToggle.w / 2,
      y: sl.musicToggle.y + sl.musicToggle.h / 2,
      width: sl.musicToggle.w,
      height: sl.musicToggle.h,
      label: `MUSIC: ${settings.musicEnabled ? 'ON' : 'OFF'}`,
      icon: settings.musicEnabled ? 'icon_sound_on' : 'icon_sound_off',
      variant: settings.musicEnabled ? 'success' : 'ghost',
      fontSize: isTwoCol ? 12 : 14,
      onClick: () => {
        this._updateSettings({ musicEnabled: !settings.musicEnabled });
        this._buildUI();
      }
    });

    const sfxToggle = createButton(this, {
      x: sl.sfxToggle.x + sl.sfxToggle.w / 2,
      y: sl.sfxToggle.y + sl.sfxToggle.h / 2,
      width: sl.sfxToggle.w,
      height: sl.sfxToggle.h,
      label: `SFX: ${settings.sfxEnabled ? 'ON' : 'OFF'}`,
      icon: settings.sfxEnabled ? 'icon_sound_on' : 'icon_sound_off',
      variant: settings.sfxEnabled ? 'success' : 'ghost',
      fontSize: isTwoCol ? 12 : 14,
      onClick: () => {
        this._updateSettings({ sfxEnabled: !settings.sfxEnabled });
        this._buildUI();
      }
    });
    panel.add([musicToggle, sfxToggle]);

    this._createSlider(
      panel,
      sl.musicSlider.x,
      sl.musicSlider.y,
      sl.musicSlider.w,
      0,
      1,
      settings.musicVolume,
      'MUSIC VOLUME',
      (v) => `${Math.round(v * 100)}%`,
      (v) => this._updateSettings({ musicVolume: v }),
      sl.musicSlider.h
    );

    this._createSlider(
      panel,
      sl.sfxSlider.x,
      sl.sfxSlider.y,
      sl.sfxSlider.w,
      0,
      1,
      settings.sfxVolume,
      'SFX VOLUME',
      (v) => `${Math.round(v * 100)}%`,
      (v) => this._updateSettings({ sfxVolume: v }),
      sl.sfxSlider.h
    );

    // Shooting mode selector
    const modeLbl = this.add.text(sl.modeLabel.x, sl.modeLabel.y, 'SHOOTING MODE', {
      fontFamily: FONTS.display,
      fontSize: isTwoCol ? '11px' : '13px',
      fontStyle: 'bold',
      color: COLORS.steelHex,
      letterSpacing: 1.4
    }).setOrigin(0, 0);
    panel.add(modeLbl);

    const manualBtn = createButton(this, {
      x: sl.manualBtn.x + sl.manualBtn.w / 2,
      y: sl.manualBtn.y + sl.manualBtn.h / 2,
      width: sl.manualBtn.w,
      height: sl.manualBtn.h,
      label: isTwoCol ? 'MANUAL' : 'MANUAL AIM',
      icon: 'icon_gun',
      variant: settings.shootingMode === 'manual' ? 'amber' : 'secondary',
      selected: settings.shootingMode === 'manual',
      fontSize: isTwoCol ? 12 : 14,
      onClick: () => {
        this._updateSettings({ shootingMode: 'manual' });
        this._buildUI();
      }
    });
    const autoBtn = createButton(this, {
      x: sl.autoBtn.x + sl.autoBtn.w / 2,
      y: sl.autoBtn.y + sl.autoBtn.h / 2,
      width: sl.autoBtn.w,
      height: sl.autoBtn.h,
      label: isTwoCol ? 'AUTO' : 'AUTO FIRE',
      icon: 'icon_play',
      variant: settings.shootingMode === 'auto' ? 'success' : 'secondary',
      selected: settings.shootingMode === 'auto',
      fontSize: isTwoCol ? 12 : 14,
      onClick: () => {
        this._updateSettings({ shootingMode: 'auto' });
        this._buildUI();
      }
    });
    panel.add([manualBtn, autoBtn]);

    // Aim Sensitivity slider
    this._createSlider(
      panel,
      sl.sensSlider.x,
      sl.sensSlider.y,
      sl.sensSlider.w,
      0.4,
      2.0,
      settings.aimSensitivity,
      'AIM SENSITIVITY',
      (v) => `${v.toFixed(1)}x`,
      (v) => this._updateSettings({ aimSensitivity: v }),
      sl.sensSlider.h
    );

    // Reduced Visual Effects toggle
    const fxBtn = createButton(this, {
      x: sl.fxBtn.x + sl.fxBtn.w / 2,
      y: sl.fxBtn.y + sl.fxBtn.h / 2,
      width: sl.fxBtn.w,
      height: sl.fxBtn.h,
      label: isTwoCol
        ? `REDUCED VFX: ${settings.reducedEffects ? 'ON' : 'OFF'}`
        : `REDUCED VISUAL EFFECTS: ${settings.reducedEffects ? 'ON' : 'OFF'}`,
      sublabel: isTwoCol
        ? (settings.reducedEffects ? 'Low shake & flashes' : 'Full atmosphere')
        : (settings.reducedEffects ? 'Disables heavy shakes, embers, and flashing' : 'Full dark horror atmosphere & effects'),
      variant: settings.reducedEffects ? 'amber' : 'secondary',
      fontSize: isTwoCol ? 12 : 14,
      subFontSize: isTwoCol ? 9 : 10,
      onClick: () => {
        this._updateSettings({ reducedEffects: !settings.reducedEffects });
        this._buildUI();
      }
    });
    panel.add(fxBtn);

    // Phase 15 action row: Mobile Controls Customizer, Fullscreen toggle, Install App / Update
    const customizeBtn = createButton(this, {
      x: sl.customizeBtn.x + sl.customizeBtn.w / 2,
      y: sl.customizeBtn.y + sl.customizeBtn.h / 2,
      width: sl.customizeBtn.w,
      height: sl.customizeBtn.h,
      label: isTwoCol ? 'CUSTOMIZE CONTROLS' : 'CUSTOMIZE LAYOUT',
      icon: 'icon_settings',
      variant: 'amber',
      fontSize: isTwoCol ? 11 : 11,
      onClick: () => {
        this.scene.start('ControlCustomizerScene', { returnTo: 'SettingsScene' });
      }
    });

    const fsSupported = isFullscreenSupported();
    const fsActive = fsSupported && isFullscreenActive();
    const fullscreenBtn = createButton(this, {
      x: sl.fullscreenBtn.x + sl.fullscreenBtn.w / 2,
      y: sl.fullscreenBtn.y + sl.fullscreenBtn.h / 2,
      width: sl.fullscreenBtn.w,
      height: sl.fullscreenBtn.h,
      label: !fsSupported ? 'FULLSCREEN N/A' : fsActive ? 'EXIT FULLSCREEN' : 'ENTER FULLSCREEN',
      variant: fsActive ? 'amber' : 'secondary',
      disabled: !fsSupported,
      fontSize: 11,
      onClick: async () => {
        if (isFullscreenActive()) {
          await exitFullscreen();
        } else {
          const res = await requestImmersiveFullscreen(document.documentElement, { lockLandscape: true });
          if (!res.entered) showToast(this, 'FULLSCREEN UNAVAILABLE', COLORS.amberHex);
        }
        if (this.scene?.isActive?.()) this._buildUI();
      }
    });

    const updateReady = getUpdateReady();
    const standalone = isStandaloneMode();
    const installBtn = createButton(this, {
      x: sl.installBtn.x + sl.installBtn.w / 2,
      y: sl.installBtn.y + sl.installBtn.h / 2,
      width: sl.installBtn.w,
      height: sl.installBtn.h,
      label: updateReady ? 'UPDATE READY' : standalone ? 'APP INSTALLED' : 'INSTALL APP',
      variant: updateReady ? 'success' : standalone ? 'ghost' : 'secondary',
      fontSize: 11,
      onClick: () => {
        if (updateReady) {
          applyServiceWorkerUpdate();
          return;
        }
        this.resetStep = 2;
        this._buildUI();
      }
    });
    panel.add([customizeBtn, fullscreenBtn, installBtn]);

    // Reset progress button (separated in bottom footer bar on landscape)
    const resetBtn = createButton(this, {
      x: sl.resetBtn.x + sl.resetBtn.w / 2,
      y: sl.resetBtn.y + sl.resetBtn.h / 2,
      width: sl.resetBtn.w,
      height: sl.resetBtn.h,
      label: 'RESET ALL PROGRESS',
      icon: 'icon_skull',
      variant: 'danger',
      fontSize: isTwoCol ? 13 : 14,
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

    // Inline Install Shadow Survival PWA Guide modal
    if (this.resetStep === 2) {
      const dim = this.add.rectangle(width / 2, height / 2, width, height, 0x050608, 0.78).setInteractive();
      this.content.add(dim);

      const mW = Math.min(width - 36, 440);
      const mH = Math.min(height - 32, 310);
      const modal = this.add.container(width / 2, height / 2);
      const mBg = this.add.graphics();
      drawPanel(mBg, -mW / 2, -mH / 2, mW, mH, COLORS.amber, 10, 0x111419, 0.98, 0.92, 2);
      modal.add(mBg);

      const mTitle = this.add.text(0, -mH / 2 + 24, 'INSTALL SHADOW SURVIVAL', {
        fontFamily: FONTS.display,
        fontSize: '20px',
        fontStyle: 'bold',
        color: COLORS.amberHex,
        letterSpacing: 1.5
      }).setOrigin(0.5, 0);

      const guideText = INSTALL_GUIDE_STEPS.map((s, idx) => `${idx + 1}. ${s}`).join('\n');
      const mBody = this.add.text(-mW / 2 + 22, -mH / 2 + 64, guideText, {
        fontFamily: FONTS.body,
        fontSize: '12px',
        color: COLORS.boneHex,
        lineSpacing: 8,
        wordWrap: { width: mW - 44 }
      }).setOrigin(0, 0);

      const mNote = this.add.text(0, mH / 2 - 84, INSTALL_GUIDE_NOTE, {
        fontFamily: FONTS.body,
        fontSize: '10px',
        color: '#9aa0a6',
        align: 'center',
        wordWrap: { width: mW - 40 }
      }).setOrigin(0.5);

      modal.add([mTitle, mBody, mNote]);

      const canPrompt = canPromptInstall();
      const closeW = canPrompt ? Math.floor((mW - 52) / 2) : 160;
      if (canPrompt) {
        modal.add(createButton(this, {
          x: -closeW / 2 - 6,
          y: mH / 2 - 38,
          width: closeW,
          height: 40,
          label: 'INSTALL NOW',
          variant: 'success',
          fontSize: 13,
          onClick: async () => {
            const res = await promptInstall();
            showToast(this, res.outcome === 'accepted' ? 'INSTALLING APP' : 'INSTALL CANCELLED', res.outcome === 'accepted' ? COLORS.greenHex : COLORS.amberHex);
            this.resetStep = 0;
            if (this.scene?.isActive?.()) this._buildUI();
          }
        }));
      }
      modal.add(createButton(this, {
        x: canPrompt ? closeW / 2 + 6 : 0,
        y: mH / 2 - 38,
        width: closeW,
        height: 40,
        label: 'CLOSE',
        variant: 'secondary',
        fontSize: 13,
        onClick: () => {
          this.resetStep = 0;
          this._buildUI();
        }
      }));
      this.content.add(modal);
    }
  }
}

export default SettingsScene;
