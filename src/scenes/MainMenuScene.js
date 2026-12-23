import { COLORS, FONTS, GAME_INFO, MAPS } from '../config.js';
import {
  createButton,
  drawHorrorBackdrop,
  drawPanel,
  formatNumber,
  formatTime,
  hasTexture,
  isCompactViewport,
  isTouchDevice,
  playSfx,
  showToast
} from '../ui/MenuUI.js';
import {
  exitFullscreen,
  isFullscreenActive,
  isFullscreenSupported,
  requestImmersiveFullscreen,
  subscribeFullscreenChange
} from '../utils/mobileViewport.js';

export class MainMenuScene extends Phaser.Scene {
  constructor() {
    super('MainMenuScene');
    this.backdrop = null;
    this.content = null;
  }

  create() {
    this.saveManager = this.registry.get('saveManager');
    this.audioManager = this.registry.get('audioManager');
    this.achievementManager = this.registry.get('achievementManager');

    if (this.audioManager && typeof this.audioManager.playMusic === 'function') {
      try {
        this.audioManager.playMusic('menu');
      } catch {
        // Audio may still be locked until first user gesture
      }
    }

    // Unlock audio smoothly on first pointer interaction
    this.input.once('pointerdown', () => {
      if (this.audioManager && typeof this.audioManager.unlock === 'function') {
        this.audioManager.unlock();
      }
      if (this.audioManager && typeof this.audioManager.playMusic === 'function') {
        this.audioManager.playMusic('menu');
      }
    });

    this._buildUI();

    this._onResize = () => {
      this._buildUI();
    };
    this.scale.on('resize', this._onResize);

    this._unsubFullscreen = subscribeFullscreenChange(() => {
      if (this.scene?.isActive?.()) {
        this._buildUI();
      }
    });

    this.events.once('shutdown', () => {
      this.scale.off('resize', this._onResize);
      if (this._unsubFullscreen) {
        this._unsubFullscreen();
        this._unsubFullscreen = null;
      }
      if (this.backdrop) {
        this.backdrop.destroy();
        this.backdrop = null;
      }
    });
  }

  _buildUI() {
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
    const data = this.saveManager ? this.saveManager.getData() : {};
    const selectedMapId = data.selectedMap || 'city';
    const selectedMap = MAPS.find((m) => m.id === selectedMapId) || MAPS[0];

    this.backdrop = drawHorrorBackdrop(this, width, height, {
      accentColor: COLORS.blood,
      secondaryColor: selectedMap.accentColor || COLORS.amber
    });

    this.content = this.add.container(0, 0);

    // Subtle decorative silhouette accents on wide viewports
    if (!compact && width >= 960) {
      const decor = this.add.graphics();
      decor.lineStyle(1, COLORS.blood, 0.22);
      decor.strokeCircle(width * 0.5, height * 0.44, Math.min(width, height) * 0.42);
      decor.lineStyle(1, COLORS.steel, 0.1);
      decor.strokeCircle(width * 0.5, height * 0.44, Math.min(width, height) * 0.46);
      this.content.add(decor);
    }

    const shortLandscape = width > height && height < 520;
    // Measure vertical budget cleanly from top down so portrait 390x844 and landscape 844x390 never overlap
    let cursorY = shortLandscape ? 14 : compact ? Math.max(24, Math.round(height * 0.045)) : Math.max(34, Math.round(height * 0.065));

    // Top-right Fullscreen toggle on mobile/touch or compact viewports when supported
    if ((compact || isTouchDevice()) && isFullscreenSupported()) {
      const fsActive = isFullscreenActive();
      const fsW = shortLandscape ? 132 : 124;
      const fsH = 38;
      const fsBtn = createButton(this, {
        x: width - fsW / 2 - 12,
        y: fsH / 2 + 10,
        width: fsW,
        height: fsH,
        label: fsActive ? 'EXIT FULL' : 'ENTER FULLSCREEN',
        variant: fsActive ? 'amber' : 'ghost',
        fontSize: fsActive ? 11 : 10,
        radius: 6,
        onClick: async () => {
          if (isFullscreenActive()) {
            await exitFullscreen();
          } else {
            const res = await requestImmersiveFullscreen(document.documentElement, { lockLandscape: true });
            if (!res.entered) {
              showToast(this, 'FULLSCREEN UNAVAILABLE', COLORS.amberHex);
            }
          }
        }
      });
      this.content.add(fsBtn);
    }

    // Edition / status eyebrow
    const eyebrow = this.add.text(width / 2, cursorY, 'OUTBREAK CONTAINMENT // V' + GAME_INFO.version, {
      fontFamily: FONTS.body,
      fontSize: compact ? '10px' : '11px',
      fontStyle: 'bold',
      color: COLORS.bloodHex,
      letterSpacing: compact ? 1.5 : 3
    }).setOrigin(0.5, 0);
    this.content.add(eyebrow);
    cursorY += eyebrow.height + (compact ? 6 : 8);

    // Main title
    const titleSize = compact
      ? Math.max(30, Math.min(44, Math.floor(width * 0.098)))
      : Math.max(54, Math.min(72, Math.floor(width * 0.06)));

    const titleShadow = this.add.text(width / 2 + 3, cursorY + 4, GAME_INFO.title, {
      fontFamily: FONTS.display,
      fontSize: `${titleSize}px`,
      fontStyle: 'bold',
      color: '#450a0a',
      letterSpacing: compact ? 3 : 5
    }).setOrigin(0.5, 0);

    const titleText = this.add.text(width / 2, cursorY, GAME_INFO.title, {
      fontFamily: FONTS.display,
      fontSize: `${titleSize}px`,
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: compact ? 3 : 5,
      stroke: '#090a0d',
      strokeThickness: 6
    }).setOrigin(0.5, 0);

    this.content.add([titleShadow, titleText]);
    cursorY += titleText.height + (compact ? 6 : 10);

    // Crisp crimson divider bar
    const divW = Math.min(width - 48, compact ? 250 : 380);
    const divider = this.add.graphics();
    divider.fillStyle(COLORS.blood, 0.9);
    divider.fillRect(width / 2 - divW / 2, cursorY, divW, 2);
    divider.fillStyle(COLORS.amber, 0.95);
    divider.fillRect(width / 2 - 28, cursorY - 1, 56, 4);
    this.content.add(divider);
    cursorY += compact ? 10 : 12;

    // Tagline (wrapped neatly with measured height!)
    const tagline = this.add.text(width / 2, cursorY, GAME_INFO.tagline, {
      fontFamily: FONTS.body,
      fontSize: compact ? '12px' : '14px',
      fontStyle: 'bold',
      color: '#ced4da',
      align: 'center',
      wordWrap: { width: Math.min(width - 36, 520) },
      letterSpacing: compact ? 0.6 : 1.2
    }).setOrigin(0.5, 0);
    this.content.add(tagline);
    cursorY += tagline.height + (compact ? 18 : 24);

    // Map selector pill strip for Survival Mode
    const mapStripW = Math.min(width - 28, compact ? 356 : 492);
    const mapLabel = this.add.text(width / 2, cursorY, 'SURVIVAL ZONE', {
      fontFamily: FONTS.display,
      fontSize: '11px',
      fontStyle: 'bold',
      color: COLORS.steelHex,
      letterSpacing: 2
    }).setOrigin(0.5, 0);
    this.content.add(mapLabel);
    cursorY += mapLabel.height + 6;

    const pillH = compact ? 38 : 42;
    const pillGap = 8;
    const pillW = Math.floor((mapStripW - pillGap * (MAPS.length - 1)) / MAPS.length);
    const startX = width / 2 - mapStripW / 2 + pillW / 2;

    MAPS.forEach((m, idx) => {
      const shortLabel = m.id === 'city' ? 'CITY' : m.id === 'forest' ? 'FOREST' : 'MILITARY';
      const isSelected = m.id === selectedMapId;
      const btn = createButton(this, {
        x: startX + idx * (pillW + pillGap),
        y: cursorY + pillH / 2,
        width: pillW,
        height: pillH,
        label: shortLabel,
        variant: isSelected ? 'amber' : 'secondary',
        selected: isSelected,
        fontSize: compact ? 13 : 15,
        radius: 6,
        onClick: () => {
          if (this.saveManager) this.saveManager.selectMap(m.id);
          this._buildUI();
        }
      });
      this.content.add(btn);
    });
    cursorY += pillH + 6;

    const mapDesc = this.add.text(width / 2, cursorY, `${selectedMap.name}  •  ${selectedMap.subtitle}`, {
      fontFamily: FONTS.body,
      fontSize: compact ? '11px' : '12px',
      color: selectedMap.accentHex || COLORS.amberHex,
      align: 'center',
      wordWrap: { width: mapStripW }
    }).setOrigin(0.5, 0);
    this.content.add(mapDesc);
    cursorY += mapDesc.height + (compact ? 18 : 24);

    // Primary & secondary action buttons
    if (shortLandscape) {
      const colW2 = Math.min(268, Math.floor((width - 72) / 2));
      const rowGap = 8;
      const topRowY = Math.max(cursorY - 8, 178);
      const bH = 42;
      const survivalBtn = createButton(this, {
        x: width / 2 - colW2 / 2 - 8,
        y: topRowY + 26,
        width: colW2,
        height: 52,
        label: 'SURVIVAL',
        sublabel: `DEPLOY: ${selectedMap.id.toUpperCase()}`,
        icon: 'icon_play',
        variant: 'primary',
        fontSize: 18,
        subFontSize: 9,
        onClick: () => {
          const mapId = this.saveManager ? this.saveManager.getData().selectedMap : selectedMap.id;
          this.scene.start('GameScene', { mode: 'survival', mapId });
        }
      });
      const campaignBtn = createButton(this, {
        x: width / 2 + colW2 / 2 + 8,
        y: topRowY + 26,
        width: colW2,
        height: 52,
        label: 'CAMPAIGN',
        icon: 'icon_campaign',
        variant: 'secondary',
        fontSize: 17,
        onClick: () => this.scene.start('CampaignScene')
      });
      const r2Y = topRowY + 52 + rowGap + bH / 2;
      const triGap = 8;
      const triW = Math.floor((colW2 * 2 + 16 - triGap * 2) / 3);
      const achCount = this.achievementManager ? `${this.achievementManager.getUnlockedCount()}/${this.achievementManager.getTotalCount()}` : '';
      const shopBtn = createButton(this, {
        x: width / 2 - triW - triGap,
        y: r2Y,
        width: triW,
        height: bH,
        label: 'SHOP',
        icon: 'icon_shop',
        variant: 'secondary',
        fontSize: 14,
        onClick: () => this.scene.start('ShopScene')
      });
      const achBtn = createButton(this, {
        x: width / 2,
        y: r2Y,
        width: triW,
        height: bH,
        label: achCount ? `AWARDS ${achCount}` : 'AWARDS',
        icon: 'icon_trophy',
        iconTint: COLORS.gold,
        variant: 'secondary',
        fontSize: 13,
        onClick: () => this.scene.start('AchievementsScene')
      });
      const settingsBtn = createButton(this, {
        x: width / 2 + triW + triGap,
        y: r2Y,
        width: triW,
        height: bH,
        label: 'SETTINGS',
        icon: 'icon_settings',
        variant: 'secondary',
        fontSize: 13,
        onClick: () => this.scene.start('SettingsScene')
      });
      this.content.add([survivalBtn, campaignBtn, shopBtn, achBtn, settingsBtn]);
      cursorY = r2Y + bH / 2 + 10;
    } else {
      const btnW = Math.min(width - 36, compact ? 316 : 340);
      const mainBtnH = compact ? 50 : 54;
      const secBtnH = compact ? 42 : 46;
      const btnGap = compact ? 10 : 12;

      const survivalBtn = createButton(this, {
        x: width / 2,
        y: cursorY + mainBtnH / 2,
        width: btnW,
        height: mainBtnH,
        label: 'SURVIVAL',
        sublabel: `DEPLOY TO ${selectedMap.id.toUpperCase()} ZONE`,
        icon: 'icon_play',
        variant: 'primary',
        fontSize: compact ? 20 : 22,
        subFontSize: 10,
        onClick: () => {
          const mapId = this.saveManager ? this.saveManager.getData().selectedMap : selectedMap.id;
          this.scene.start('GameScene', { mode: 'survival', mapId });
        }
      });
      this.content.add(survivalBtn);
      cursorY += mainBtnH + btnGap;

      const campaignBtn = createButton(this, {
        x: width / 2,
        y: cursorY + secBtnH / 2,
        width: btnW,
        height: secBtnH,
        label: 'CAMPAIGN',
        icon: 'icon_campaign',
        variant: 'secondary',
        fontSize: compact ? 16 : 18,
        onClick: () => this.scene.start('CampaignScene')
      });
      this.content.add(campaignBtn);
      cursorY += secBtnH + btnGap;

      const shopBtn = createButton(this, {
        x: width / 2,
        y: cursorY + secBtnH / 2,
        width: btnW,
        height: secBtnH,
        label: 'SHOP / WEAPONS',
        icon: 'icon_shop',
        variant: 'secondary',
        fontSize: compact ? 16 : 18,
        onClick: () => this.scene.start('ShopScene')
      });
      this.content.add(shopBtn);
      cursorY += secBtnH + btnGap;

      const halfGap = 10;
      const halfW = Math.floor((btnW - halfGap) / 2);
      const achCount = this.achievementManager ? `${this.achievementManager.getUnlockedCount()}/${this.achievementManager.getTotalCount()}` : '';

      const achBtn = createButton(this, {
        x: width / 2 - halfW / 2 - halfGap / 2,
        y: cursorY + secBtnH / 2,
        width: halfW,
        height: secBtnH,
        label: compact ? 'AWARDS' : 'ACHIEVEMENTS',
        sublabel: achCount ? `${achCount} UNLOCKED` : '',
        icon: 'icon_trophy',
        iconTint: COLORS.gold,
        variant: 'secondary',
        fontSize: compact ? 13 : 14,
        subFontSize: 9,
        onClick: () => this.scene.start('AchievementsScene')
      });

      const settingsBtn = createButton(this, {
        x: width / 2 + halfW / 2 + halfGap / 2,
        y: cursorY + secBtnH / 2,
        width: halfW,
        height: secBtnH,
        label: 'SETTINGS',
        icon: 'icon_settings',
        variant: 'secondary',
        fontSize: compact ? 13 : 14,
        onClick: () => this.scene.start('SettingsScene')
      });

      this.content.add([achBtn, settingsBtn]);
      cursorY += secBtnH + (compact ? 18 : 26);
    }

    // Player stats summary strip at bottom (graphics added FIRST!)
    const stripW = Math.min(width - 24, compact ? 364 : 580);
    const stripH = shortLandscape ? 48 : compact ? 58 : 66;
    const stripY = shortLandscape
      ? Math.min(height - stripH - 8, cursorY)
      : Math.min(height - stripH - (compact ? 16 : 24), Math.max(cursorY, height - stripH - 28));

    const statsPanel = this.add.container(width / 2, stripY + stripH / 2);
    const statGfx = this.add.graphics();
    drawPanel(statGfx, -stripW / 2, -stripH / 2, stripW, stripH, 0x495057, 8, 0x111419, 0.9, 0.72, 1.5);
    statsPanel.add(statGfx);

    const stats = [
      { label: 'BEST WAVE', value: String(data.bestWave || 0), color: COLORS.amberHex, icon: 'icon_wave' },
      { label: 'KILLS', value: formatNumber(data.totalKills || 0), color: COLORS.dangerHex, icon: 'icon_skull' },
      { label: 'BEST TIME', value: formatTime(data.bestSurvivalSec || 0), color: COLORS.cyanHex, icon: null },
      { label: 'COINS', value: formatNumber(data.coins || 0), color: COLORS.goldHex, icon: 'pickup_coin' }
    ];

    const colW = stripW / stats.length;
    stats.forEach((st, i) => {
      const cx = -stripW / 2 + colW * i + colW / 2;
      if (i > 0) {
        statGfx.lineStyle(1, 0x3b4048, 0.55);
        statGfx.beginPath();
        statGfx.moveTo(cx - colW / 2, -stripH / 2 + 12);
        statGfx.lineTo(cx - colW / 2, stripH / 2 - 12);
        statGfx.strokePath();
      }
      const lbl = this.add.text(cx, -12, st.label, {
        fontFamily: FONTS.body,
        fontSize: compact ? '9px' : '10px',
        fontStyle: 'bold',
        color: '#adb5bd',
        letterSpacing: 0.8
      }).setOrigin(0.5);

      const val = this.add.text(cx, 11, st.value, {
        fontFamily: FONTS.display,
        fontSize: compact ? '16px' : '20px',
        fontStyle: 'bold',
        color: st.color
      }).setOrigin(0.5);

      if (!compact && st.icon && hasTexture(this, st.icon)) {
        const ic = this.add.image(cx - val.width / 2 - 11, 11, st.icon).setDisplaySize(14, 14);
        if (st.icon !== 'pickup_coin') ic.setTint(Phaser.Display.Color.HexStringToColor(st.color).color);
        statsPanel.add(ic);
        val.setX(cx + 7);
      }

      statsPanel.add([lbl, val]);
    });

    this.content.add(statsPanel);

    // Subtle key hint on desktop
    if (!compact) {
      const hint = this.add.text(
        width / 2,
        height - 10,
        'WASD MOVE  •  MOUSE AIM  •  CLICK / AUTO FIRE  •  R RELOAD  •  1-5 WEAPONS  •  ESC PAUSE',
        {
          fontFamily: FONTS.body,
          fontSize: '10px',
          color: '#6c757d',
          letterSpacing: 1
        }
      ).setOrigin(0.5, 1);
      this.content.add(hint);
    }

    // Play subtle audio cue when pressing Enter
    if (this.input.keyboard) {
      this.input.keyboard.removeAllListeners('keydown-ENTER');
      this.input.keyboard.on('keydown-ENTER', () => {
        playSfx(this, 'button_click');
        const mapId = this.saveManager ? this.saveManager.getData().selectedMap : selectedMap.id;
        this.scene.start('GameScene', { mode: 'survival', mapId });
      });
    }
  }
}

export default MainMenuScene;
