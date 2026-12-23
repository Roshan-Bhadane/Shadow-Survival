import { COLORS, FONTS } from '../config.js';
import { createButton, drawPanel, isCompactViewport, playSfx } from '../ui/MenuUI.js';

export class PauseScene extends Phaser.Scene {
  constructor() {
    super('PauseScene');
    this.runData = {};
    this.content = null;
  }

  init(data = {}) {
    this.runData = data || {};
  }

  create() {
    this.saveManager = this.registry.get('saveManager');
    this.audioManager = this.registry.get('audioManager');

    this._buildUI();

    this._onResize = () => this._buildUI();
    this.scale.on('resize', this._onResize);

    this._onEsc = () => this._resumeGame();
    if (this.input.keyboard) {
      this.input.keyboard.on('keydown-ESC', this._onEsc);
      this.input.keyboard.on('keydown-P', this._onEsc);
    }

    this.events.once('shutdown', () => {
      this.scale.off('resize', this._onResize);
      if (this.input.keyboard) {
        this.input.keyboard.off('keydown-ESC', this._onEsc);
        this.input.keyboard.off('keydown-P', this._onEsc);
      }
    });
  }

  _buildUI() {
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
      shootingMode: 'manual',
      reducedEffects: false
    };

    this.content = this.add.container(0, 0);

    // Semi-transparent backdrop overlay
    const dim = this.add.rectangle(width / 2, height / 2, width, height, 0x050608, 0.72);
    dim.setInteractive(); // Swallow clicks behind modal
    this.content.add(dim);

    const panelW = Math.min(width - 28, compact ? 344 : 430);
    const panelH = compact ? 470 : 492;
    const panelX = width / 2;
    const panelY = height / 2;

    const panel = this.add.container(panelX, panelY);
    const bg = this.add.graphics();
    drawPanel(bg, -panelW / 2, -panelH / 2, panelW, panelH, COLORS.amber, 10, 0x111419, 0.96, 0.85, 2);
    panel.add(bg);

    let y = -panelH / 2 + 28;

    const title = this.add.text(0, y, 'PAUSED', {
      fontFamily: FONTS.display,
      fontSize: compact ? '28px' : '34px',
      fontStyle: 'bold',
      color: COLORS.amberHex,
      letterSpacing: 4
    }).setOrigin(0.5, 0);
    panel.add(title);
    y += title.height + 6;

    const sub = this.add.text(0, y, this.runData.mission?.title || (this.runData.mapId ? `${this.runData.mapId.toUpperCase()} SURVIVAL` : 'RUN SUSPENDED'), {
      fontFamily: FONTS.body,
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#adb5bd',
      letterSpacing: 1.5
    }).setOrigin(0.5, 0);
    panel.add(sub);
    y += sub.height + 20;

    const btnW = panelW - 44;
    const btnH = compact ? 44 : 46;

    const resumeBtn = createButton(this, {
      x: 0,
      y: y + btnH / 2,
      width: btnW,
      height: btnH,
      label: 'RESUME',
      icon: 'icon_play',
      variant: 'primary',
      fontSize: 18,
      onClick: () => this._resumeGame()
    });
    panel.add(resumeBtn);
    y += btnH + 10;

    const restartBtn = createButton(this, {
      x: 0,
      y: y + btnH / 2,
      width: btnW,
      height: btnH,
      label: 'RESTART',
      icon: 'icon_restart',
      variant: 'secondary',
      fontSize: 16,
      onClick: () => this._restartGame()
    });
    panel.add(restartBtn);
    y += btnH + 16;

    // Inline quick settings panel
    const quickH = 128;
    const quickGfx = this.add.graphics();
    drawPanel(quickGfx, -btnW / 2, y, btnW, quickH, 0x3b4048, 8, 0x0b0e13, 0.9, 0.7, 1);
    panel.add(quickGfx);

    const quickTitle = this.add.text(0, y + 10, 'QUICK SETTINGS', {
      fontFamily: FONTS.display,
      fontSize: '12px',
      fontStyle: 'bold',
      color: COLORS.steelHex,
      letterSpacing: 1.5
    }).setOrigin(0.5, 0);
    panel.add(quickTitle);

    const colGap = 8;
    const cellW = Math.floor((btnW - 22 - colGap) / 2);
    const cellH = 38;
    const leftX = -cellW / 2 - colGap / 2;
    const rightX = cellW / 2 + colGap / 2;
    const row1Y = y + 52;
    const row2Y = y + 98;

    const applySettings = (partial) => {
      if (this.saveManager) {
        const updated = this.saveManager.updateSettings(partial);
        if (this.audioManager) {
          if (typeof this.audioManager.applyVolumes === 'function') this.audioManager.applyVolumes();
          if (typeof this.audioManager.refreshMusicState === 'function') this.audioManager.refreshMusicState();
        }
        const gameScene = this.scene.get('GameScene');
        if (gameScene && typeof gameScene.applySettings === 'function') {
          gameScene.applySettings(updated);
        }
      }
      this._buildUI();
    };

    const modeBtn = createButton(this, {
      x: leftX,
      y: row1Y,
      width: cellW,
      height: cellH,
      label: `AIM: ${settings.shootingMode === 'auto' ? 'AUTO' : 'MANUAL'}`,
      variant: settings.shootingMode === 'auto' ? 'success' : 'amber',
      fontSize: 12,
      radius: 6,
      onClick: () => applySettings({ shootingMode: settings.shootingMode === 'auto' ? 'manual' : 'auto' })
    });

    const musicBtn = createButton(this, {
      x: rightX,
      y: row1Y,
      width: cellW,
      height: cellH,
      label: `MUSIC: ${settings.musicEnabled ? 'ON' : 'OFF'}`,
      variant: settings.musicEnabled ? 'success' : 'ghost',
      fontSize: 12,
      radius: 6,
      onClick: () => applySettings({ musicEnabled: !settings.musicEnabled })
    });

    const sfxBtn = createButton(this, {
      x: leftX,
      y: row2Y,
      width: cellW,
      height: cellH,
      label: `SFX: ${settings.sfxEnabled ? 'ON' : 'OFF'}`,
      variant: settings.sfxEnabled ? 'success' : 'ghost',
      fontSize: 12,
      radius: 6,
      onClick: () => applySettings({ sfxEnabled: !settings.sfxEnabled })
    });

    const fxBtn = createButton(this, {
      x: rightX,
      y: row2Y,
      width: cellW,
      height: cellH,
      label: `FX: ${settings.reducedEffects ? 'LOW' : 'FULL'}`,
      variant: settings.reducedEffects ? 'amber' : 'secondary',
      fontSize: 12,
      radius: 6,
      onClick: () => applySettings({ reducedEffects: !settings.reducedEffects })
    });

    panel.add([modeBtn, musicBtn, sfxBtn, fxBtn]);
    y += quickH + 16;

    const fullSettingsBtn = createButton(this, {
      x: 0,
      y: y + 20,
      width: btnW,
      height: 40,
      label: 'FULL SETTINGS',
      icon: 'icon_settings',
      variant: 'ghost',
      fontSize: 14,
      onClick: () => {
        this.scene.stop('GameScene');
        this.scene.start('SettingsScene', { returnTo: 'MainMenuScene' });
      }
    });
    panel.add(fullSettingsBtn);
    y += 50;

    const menuBtn = createButton(this, {
      x: 0,
      y: y + 22,
      width: btnW,
      height: 44,
      label: 'MAIN MENU',
      icon: 'icon_home',
      variant: 'danger',
      fontSize: 16,
      onClick: () => {
        this.scene.stop('GameScene');
        this.scene.start('MainMenuScene');
      }
    });
    panel.add(menuBtn);

    this.content.add(panel);
  }

  _resumeGame() {
    playSfx(this, 'button_click');
    const gameScene = this.scene.get('GameScene');
    if (gameScene && gameScene.scene.isPaused()) {
      this.scene.resume('GameScene');
    }
    this.scene.stop();
  }

  _restartGame() {
    playSfx(this, 'button_click');
    this.scene.stop('GameScene');
    const nextData = this.runData?.mode
      ? this.runData
      : { mode: 'survival', mapId: this.saveManager?.getData?.().selectedMap || 'city' };
    this.scene.start('GameScene', nextData);
  }
}

export default PauseScene;
