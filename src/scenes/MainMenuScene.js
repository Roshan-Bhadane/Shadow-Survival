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
import { computeMainMenuLayout, readSafeAreaInsets } from '../utils/mobileLayout.js';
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
    const safeArea = readSafeAreaInsets();
    const layout = computeMainMenuLayout(width, height, safeArea);
    const shortLandscape = layout.mode === 'short-landscape';
    const data = this.saveManager ? this.saveManager.getData() : {};
    const selectedMapId = data.selectedMap || 'city';
    const selectedMap = MAPS.find((m) => m.id === selectedMapId) || MAPS[0];

    this.backdrop = drawHorrorBackdrop(this, width, height, {
      accentColor: COLORS.blood,
      secondaryColor: selectedMap.accentColor || COLORS.amber
    });

    this.content = this.add.container(0, 0);

    // Subtle decorative silhouette accents on wide desktop viewports
    if (!compact && !shortLandscape && width >= 960) {
      const decor = this.add.graphics();
      decor.lineStyle(1, COLORS.blood, 0.22);
      decor.strokeCircle(width * 0.5, height * 0.44, Math.min(width, height) * 0.42);
      decor.lineStyle(1, COLORS.steel, 0.1);
      decor.strokeCircle(width * 0.5, height * 0.44, Math.min(width, height) * 0.46);
      this.content.add(decor);
    }

    // Top-right Fullscreen toggle on mobile/touch or compact viewports when supported
    if ((compact || shortLandscape || isTouchDevice()) && isFullscreenSupported()) {
      const fsActive = isFullscreenActive();
      const fsRect = layout.fullscreenBtn || {
        x: width - safeArea.right - 136,
        y: safeArea.top + 10,
        w: 124,
        h: 38
      };
      const fsBtn = createButton(this, {
        x: fsRect.x + fsRect.w / 2,
        y: fsRect.y + fsRect.h / 2,
        width: fsRect.w,
        height: fsRect.h,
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

    const achCount = this.achievementManager
      ? `${this.achievementManager.getUnlockedCount()}/${this.achievementManager.getTotalCount()}`
      : '';

    const heroArea = layout.heroArea;
    const heroCx = heroArea.x + heroArea.w / 2;
    const heroGroup = this.add.container(0, 0);
    let ly = 0;

    // Edition / status eyebrow
    const eyebrow = this.add.text(heroCx, ly, 'OUTBREAK CONTAINMENT // V' + GAME_INFO.version, {
      fontFamily: FONTS.body,
      fontSize: shortLandscape ? '9px' : compact ? '10px' : '11px',
      fontStyle: 'bold',
      color: COLORS.bloodHex,
      letterSpacing: shortLandscape ? 1.2 : compact ? 1.5 : 3
    }).setOrigin(0.5, 0);
    heroGroup.add(eyebrow);
    ly += eyebrow.height + (shortLandscape ? 3 : compact ? 6 : 8);

    // Main title
    const titleSize = shortLandscape
      ? Math.max(26, Math.min(40, Math.floor(heroArea.w * 0.105)))
      : compact
        ? Math.max(30, Math.min(44, Math.floor(width * 0.098)))
        : Math.max(46, Math.min(72, Math.floor(width * 0.056)));

    const titleShadow = this.add.text(heroCx + 3, ly + 4, GAME_INFO.title, {
      fontFamily: FONTS.display,
      fontSize: `${titleSize}px`,
      fontStyle: 'bold',
      color: '#450a0a',
      letterSpacing: shortLandscape ? 2 : compact ? 3 : 5
    }).setOrigin(0.5, 0);

    const titleText = this.add.text(heroCx, ly, GAME_INFO.title, {
      fontFamily: FONTS.display,
      fontSize: `${titleSize}px`,
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: shortLandscape ? 2 : compact ? 3 : 5,
      stroke: '#090a0d',
      strokeThickness: shortLandscape ? 4 : 6
    }).setOrigin(0.5, 0);

    const maxTitleW = heroArea.w - 8;
    if (titleText.width > maxTitleW && maxTitleW > 80) {
      const ts = maxTitleW / titleText.width;
      titleText.setScale(ts);
      titleShadow.setScale(ts);
    }

    heroGroup.add([titleShadow, titleText]);
    ly += Math.round(titleText.displayHeight) + (shortLandscape ? 5 : compact ? 6 : 10);

    // Crisp crimson divider bar
    const divW = Math.min(heroArea.w - 32, shortLandscape ? 230 : compact ? 250 : 380);
    const divider = this.add.graphics();
    divider.fillStyle(COLORS.blood, 0.9);
    divider.fillRect(heroCx - divW / 2, ly, divW, 2);
    divider.fillStyle(COLORS.amber, 0.95);
    divider.fillRect(heroCx - 28, ly - 1, 56, 4);
    heroGroup.add(divider);
    ly += shortLandscape ? 7 : compact ? 10 : 12;

    // Tagline (wrapped neatly with measured height!)
    const tagline = this.add.text(heroCx, ly, GAME_INFO.tagline, {
      fontFamily: FONTS.body,
      fontSize: shortLandscape ? '11px' : compact ? '12px' : '14px',
      fontStyle: 'bold',
      color: '#ced4da',
      align: 'center',
      wordWrap: { width: Math.min(heroArea.w - 12, 520) },
      letterSpacing: shortLandscape ? 0.4 : compact ? 0.6 : 1.2
    }).setOrigin(0.5, 0);
    heroGroup.add(tagline);
    ly += tagline.height + (shortLandscape ? 10 : compact ? 16 : 22);

    // Map selector pill strip for Survival Mode
    const mapStripW = shortLandscape
      ? Math.min(heroArea.w - 8, 336)
      : Math.min(width - safeArea.left - safeArea.right - 28, compact ? 356 : 492);
    const mapLabel = this.add.text(heroCx, ly, 'SURVIVAL ZONE', {
      fontFamily: FONTS.display,
      fontSize: shortLandscape ? '10px' : '11px',
      fontStyle: 'bold',
      color: COLORS.steelHex,
      letterSpacing: 2
    }).setOrigin(0.5, 0);
    heroGroup.add(mapLabel);
    ly += mapLabel.height + (shortLandscape ? 4 : 6);

    const pillH = layout.mapPills[0].h;
    const pillGap = shortLandscape ? 6 : 8;
    const pillW = Math.floor((mapStripW - pillGap * (MAPS.length - 1)) / MAPS.length);
    const actualPillStripW = pillW * MAPS.length + pillGap * (MAPS.length - 1);
    const startX = heroCx - actualPillStripW / 2 + pillW / 2;

    MAPS.forEach((m, idx) => {
      const shortLabel = m.id === 'city' ? 'CITY' : m.id === 'forest' ? 'FOREST' : 'MILITARY';
      const isSelected = m.id === selectedMapId;
      const btn = createButton(this, {
        x: startX + idx * (pillW + pillGap),
        y: ly + pillH / 2,
        width: pillW,
        height: pillH,
        label: shortLabel,
        variant: isSelected ? 'amber' : 'secondary',
        selected: isSelected,
        fontSize: shortLandscape ? 12 : compact ? 13 : 15,
        radius: 6,
        onClick: () => {
          if (this.saveManager) this.saveManager.selectMap(m.id);
          this._buildUI();
        }
      });
      heroGroup.add(btn);
    });
    ly += pillH + (shortLandscape ? 5 : 6);

    const mapDesc = this.add.text(heroCx, ly, `${selectedMap.name}  •  ${selectedMap.subtitle}`, {
      fontFamily: FONTS.body,
      fontSize: shortLandscape ? '10px' : compact ? '11px' : '12px',
      color: selectedMap.accentHex || COLORS.amberHex,
      align: 'center',
      wordWrap: { width: mapStripW }
    }).setOrigin(0.5, 0);
    heroGroup.add(mapDesc);
    ly += mapDesc.height;

    // Vertically center the measured hero block inside layout.heroArea without ever overflowing it
    if (ly > heroArea.h && heroArea.h > 80) {
      const s = heroArea.h / ly;
      heroGroup.setPosition(heroCx * (1 - s), heroArea.y);
      heroGroup.setScale(s);
    } else {
      heroGroup.setY(Math.round(heroArea.y + Math.max(0, (heroArea.h - ly) / 2)));
    }
    this.content.add(heroGroup);

    // Primary & secondary action buttons driven directly from pure layout rects
    const sb = layout.survivalBtn;
    const cb = layout.campaignBtn;
    const sh = layout.shopBtn;
    const sv = layout.survivorBtn;
    const ab = layout.achBtn;
    const st = layout.settingsBtn;
    const tightNav = shortLandscape && sh.w < 106;
    const navPadX = shortLandscape ? (tightNav ? 5 : 9) : 14;
    const navIconSize = shortLandscape ? 14 : null;

    const survivalBtn = createButton(this, {
      x: sb.x + sb.w / 2,
      y: sb.y + sb.h / 2,
      width: sb.w,
      height: sb.h,
      label: 'SURVIVAL',
      sublabel: shortLandscape ? `DEPLOY: ${selectedMap.id.toUpperCase()}` : `DEPLOY TO ${selectedMap.id.toUpperCase()} ZONE`,
      icon: 'icon_play',
      variant: 'primary',
      fontSize: shortLandscape ? 17 : compact ? 20 : 22,
      subFontSize: shortLandscape ? 9 : 10,
      onClick: () => {
        const mapId = this.saveManager ? this.saveManager.getData().selectedMap : selectedMap.id;
        this.scene.start('GameScene', { mode: 'survival', mapId });
      }
    });

    const campaignBtn = createButton(this, {
      x: cb.x + cb.w / 2,
      y: cb.y + cb.h / 2,
      width: cb.w,
      height: cb.h,
      label: 'CAMPAIGN',
      icon: 'icon_campaign',
      variant: 'secondary',
      fontSize: shortLandscape ? 15 : compact ? 16 : 18,
      onClick: () => this.scene.start('CampaignScene')
    });

    const shopBtn = createButton(this, {
      x: sh.x + sh.w / 2,
      y: sh.y + sh.h / 2,
      width: sh.w,
      height: sh.h,
      label: 'SHOP',
      icon: tightNav ? null : 'icon_shop',
      iconSize: navIconSize,
      paddingX: navPadX,
      variant: 'secondary',
      fontSize: shortLandscape ? (tightNav ? 11 : 12) : compact ? 15 : 16,
      onClick: () => this.scene.start('ShopScene')
    });

    const survivorBtn = createButton(this, {
      x: sv.x + sv.w / 2,
      y: sv.y + sv.h / 2,
      width: sv.w,
      height: sv.h,
      label: 'SURVIVOR',
      icon: tightNav ? null : (hasTexture(this, 'icon_survivor') ? 'icon_survivor' : null),
      iconSize: navIconSize,
      paddingX: navPadX,
      variant: 'amber',
      fontSize: shortLandscape ? (tightNav ? 10 : 12) : compact ? 15 : 16,
      onClick: () => this.scene.start('SurvivorCustomizationScene', { returnTo: 'MainMenuScene' })
    });

    const achBtn = createButton(this, {
      x: ab.x + ab.w / 2,
      y: ab.y + ab.h / 2,
      width: ab.w,
      height: ab.h,
      label: shortLandscape ? 'AWARDS' : (compact ? 'AWARDS' : 'ACHIEVEMENTS'),
      sublabel: achCount ? (shortLandscape ? achCount : `${achCount} UNLOCKED`) : '',
      icon: tightNav ? null : 'icon_trophy',
      iconSize: navIconSize,
      iconTint: COLORS.gold,
      paddingX: navPadX,
      variant: 'secondary',
      fontSize: shortLandscape ? (tightNav ? 10 : 11) : compact ? 13 : 14,
      subFontSize: shortLandscape ? 8 : 9,
      onClick: () => this.scene.start('AchievementsScene')
    });

    const settingsBtn = createButton(this, {
      x: st.x + st.w / 2,
      y: st.y + st.h / 2,
      width: st.w,
      height: st.h,
      label: 'SETTINGS',
      icon: tightNav ? null : 'icon_settings',
      iconSize: navIconSize,
      paddingX: navPadX,
      variant: 'secondary',
      fontSize: shortLandscape ? (tightNav ? 10 : 11) : compact ? 13 : 14,
      onClick: () => this.scene.start('SettingsScene')
    });

    this.content.add([survivalBtn, campaignBtn, shopBtn, survivorBtn, achBtn, settingsBtn]);

    // Player stats summary strip at bottom (graphics added FIRST!)
    const strip = layout.statsStrip;
    const stripW = strip.w;
    const stripH = strip.h;
    const statsPanel = this.add.container(strip.x + stripW / 2, strip.y + stripH / 2);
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
    const showIcons = layout.mode === 'desktop';
    const lblOffsetY = shortLandscape ? -10 : -12;
    const valOffsetY = shortLandscape ? 9 : compact ? 10 : 11;
    const divInset = shortLandscape ? 8 : compact ? 10 : 12;

    stats.forEach((stItem, i) => {
      const cx = -stripW / 2 + colW * i + colW / 2;
      if (i > 0) {
        statGfx.lineStyle(1, 0x3b4048, 0.55);
        statGfx.beginPath();
        statGfx.moveTo(cx - colW / 2, -stripH / 2 + divInset);
        statGfx.lineTo(cx - colW / 2, stripH / 2 - divInset);
        statGfx.strokePath();
      }
      const lbl = this.add.text(cx, lblOffsetY, stItem.label, {
        fontFamily: FONTS.body,
        fontSize: (compact || shortLandscape) ? '9px' : '10px',
        fontStyle: 'bold',
        color: '#adb5bd',
        letterSpacing: 0.8
      }).setOrigin(0.5);

      const val = this.add.text(cx, valOffsetY, stItem.value, {
        fontFamily: FONTS.display,
        fontSize: shortLandscape ? '15px' : compact ? '16px' : '20px',
        fontStyle: 'bold',
        color: stItem.color
      }).setOrigin(0.5);

      if (showIcons && stItem.icon && hasTexture(this, stItem.icon)) {
        const ic = this.add.image(cx - val.width / 2 - 11, valOffsetY, stItem.icon).setDisplaySize(14, 14);
        if (stItem.icon !== 'pickup_coin') ic.setTint(Phaser.Display.Color.HexStringToColor(stItem.color).color);
        statsPanel.add(ic);
        val.setX(cx + 7);
      }

      statsPanel.add([lbl, val]);
    });

    this.content.add(statsPanel);

    // Subtle key hint on desktop
    if (layout.mode === 'desktop') {
      const hint = this.add.text(
        width / 2,
        height - safeArea.bottom - 10,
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
