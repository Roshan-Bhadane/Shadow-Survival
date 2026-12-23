import { CAMPAIGN_MISSIONS, COLORS, FONTS } from '../config.js';
import {
  createButton,
  drawHorrorBackdrop,
  drawPanel,
  formatNumber,
  formatTime
} from '../ui/MenuUI.js';
import { computeGameOverLayout, readSafeAreaInsets } from '../utils/mobileLayout.js';

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super('GameOverScene');
    this.summary = {};
    this.backdrop = null;
    this.content = null;
  }

  init(data = {}) {
    this.summary = data || {};
  }

  create() {
    this.saveManager = this.registry.get('saveManager');
    this.audioManager = this.registry.get('audioManager');

    if (this.audioManager && typeof this.audioManager.playMusic === 'function') {
      try {
        this.audioManager.playMusic('menu');
      } catch {
        // Ignore if locked
      }
    }

    this._buildUI();

    this._onResize = () => this._buildUI();
    this.scale.on('resize', this._onResize);

    this.events.once('shutdown', () => {
      this.scale.off('resize', this._onResize);
      if (this.backdrop) {
        this.backdrop.destroy();
        this.backdrop = null;
      }
    });
  }

  _getNextMission() {
    const mission = this.summary.mission;
    if (!mission) return null;
    const idx = CAMPAIGN_MISSIONS.findIndex((m) => m.id === mission.id);
    if (idx >= 0 && idx < CAMPAIGN_MISSIONS.length - 1) {
      return CAMPAIGN_MISSIONS[idx + 1];
    }
    return null;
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
    const safeArea = readSafeAreaInsets();
    const s = this.summary;
    const victory = Boolean(s.victory);
    const accent = victory ? COLORS.green : COLORS.blood;
    const accentHex = victory ? COLORS.greenHex : COLORS.dangerHex;
    const nextMission = victory ? this._getNextMission() : null;
    const newlyUnlocked = Array.isArray(s.newAchievements || s.newlyUnlocked)
      ? (s.newAchievements || s.newlyUnlocked)
      : [];
    const isNewBest = Boolean(s.isNewBest || s.isNewRecord);
    const hasAwards = newlyUnlocked.length > 0;

    const layout = computeGameOverLayout(width, height, safeArea, {
      hasNewBest: isNewBest,
      hasAwards,
      hasNextMission: Boolean(nextMission)
    });
    const isLandscape = layout.mode === 'short-landscape';
    const compact = layout.mode === 'portrait';

    this.backdrop = drawHorrorBackdrop(this, width, height, {
      accentColor: accent,
      secondaryColor: victory ? COLORS.gold : COLORS.amber
    });

    this.content = this.add.container(0, 0);

    const panel = this.add.container(layout.cardCenterX, layout.cardCenterY);

    const bg = this.add.graphics();
    drawPanel(bg, -layout.cardW / 2, -layout.cardH / 2, layout.cardW, layout.cardH, accent, 12, 0x111419, 0.96, 0.9, 2);
    panel.add(bg);

    // Header (left-aligned with inline top-right badge in short-landscape; centered otherwise)
    const heading = victory ? 'MISSION COMPLETE' : 'YOU DIED';
    const headerLeftAligned = layout.badgeInline && layout.badgeRect;
    const headerX = headerLeftAligned ? -layout.innerW / 2 : 0;
    const headerOriginX = headerLeftAligned ? 0 : 0.5;

    const title = this.add.text(headerX, layout.titleY, heading, {
      fontFamily: FONTS.display,
      fontSize: `${layout.titleFontSize}px`,
      fontStyle: 'bold',
      color: accentHex,
      letterSpacing: isLandscape ? 2 : compact ? 2.5 : 4,
      stroke: '#06070a',
      strokeThickness: isLandscape ? 3 : 4
    }).setOrigin(headerOriginX, 0);
    panel.add(title);

    const subtitleText = s.mission?.title
      ? `${s.mission.title}${victory ? ' — SECTOR SECURED' : ' — DEPLOYMENT FAILED'}`
      : victory
        ? 'OUTBREAK CONTAINED'
        : 'THE HORDE OVERWHELMED YOU';
    const subtitle = this.add.text(headerX, layout.subtitleY, subtitleText, {
      fontFamily: FONTS.body,
      fontSize: `${layout.subtitleFontSize}px`,
      fontStyle: 'bold',
      color: '#ced4da',
      align: headerLeftAligned ? 'left' : 'center',
      wordWrap: { width: layout.subtitleMaxW },
      letterSpacing: 1
    }).setOrigin(headerOriginX, 0);
    panel.add(subtitle);

    if (isNewBest && layout.badgeRect) {
      const br = layout.badgeRect;
      const badgeGfx = this.add.graphics();
      drawPanel(badgeGfx, br.x, br.y, br.w, br.h, COLORS.gold, br.h / 2, 0x332707, 0.96, 0.9, 1.5);
      panel.add(badgeGfx);
      const badgeTxt = this.add.text(br.x + br.w / 2, br.y + br.h / 2, layout.badgeInline ? '★ NEW BEST ★' : '★ NEW BEST RECORD ★', {
        fontFamily: FONTS.display,
        fontSize: layout.badgeInline ? '11px' : '12px',
        fontStyle: 'bold',
        color: COLORS.goldHex,
        letterSpacing: 1
      }).setOrigin(0.5);
      panel.add(badgeTxt);
    }

    // Stat grid (3x2 on short-landscape & desktop, 2x3 on portrait)
    const stats = [
      { label: 'SURVIVAL TIME', value: formatTime(s.survivalSec ?? 0), color: COLORS.cyanHex },
      { label: 'WAVES', value: String(s.wavesSurvived ?? s.wave ?? 0), color: COLORS.amberHex },
      { label: 'ZOMBIES KILLED', value: formatNumber(s.kills ?? 0), color: COLORS.dangerHex },
      { label: 'BOSSES KILLED', value: String(s.bossesKilled ?? 0), color: '#ff8a4c' },
      { label: 'COINS EARNED', value: `+${formatNumber(s.coinsEarned ?? 0)}`, color: COLORS.goldHex },
      { label: 'SCORE', value: formatNumber(s.score ?? 0), color: COLORS.boneHex }
    ];

    stats.forEach((st, i) => {
      const cell = layout.statCells[i];
      const cellGfx = this.add.graphics();
      drawPanel(cellGfx, cell.x, cell.y, cell.w, cell.h, 0x3b4048, isLandscape ? 7 : 8, 0x0b0e13, 0.92, 0.72, 1.2);
      panel.add(cellGfx);

      const lblY = cell.y + (isLandscape || cell.h < 50 ? Math.round(cell.h * 0.3) : 16);
      const valY = cell.y + (isLandscape || cell.h < 50 ? Math.round(cell.h * 0.68) : (compact ? 38 : 42));

      const lbl = this.add.text(cell.x + cell.w / 2, lblY, st.label, {
        fontFamily: FONTS.body,
        fontSize: `${layout.statLabelFontSize}px`,
        fontStyle: 'bold',
        color: '#adb5bd',
        letterSpacing: isLandscape ? 0.5 : 0.7
      }).setOrigin(0.5);

      const val = this.add.text(cell.x + cell.w / 2, valY, st.value, {
        fontFamily: FONTS.display,
        fontSize: `${layout.statValueFontSize}px`,
        fontStyle: 'bold',
        color: st.color
      }).setOrigin(0.5);

      panel.add([lbl, val]);
    });

    // Newly unlocked achievements
    if (hasAwards && layout.awardsRect) {
      const aw = layout.awardsRect;
      const awGfx = this.add.graphics();
      drawPanel(awGfx, aw.x, aw.y, aw.w, aw.h, COLORS.gold, 8, 0x211b09, 0.9, 0.8, 1.5);
      panel.add(awGfx);

      const awCompact = aw.h <= 42;
      const awTitle = this.add.text(0, aw.y + (awCompact ? 11 : 15), `AWARDS UNLOCKED (${newlyUnlocked.length})`, {
        fontFamily: FONTS.display,
        fontSize: awCompact ? '10px' : '12px',
        fontStyle: 'bold',
        color: COLORS.goldHex,
        letterSpacing: 1
      }).setOrigin(0.5);

      const names = newlyUnlocked.map((a) => (typeof a === 'string' ? a : a.title)).slice(0, 3).join('  •  ');
      const awBody = this.add.text(0, aw.y + (awCompact ? 25 : 36), names + (newlyUnlocked.length > 3 ? ` +${newlyUnlocked.length - 3}` : ''), {
        fontFamily: FONTS.body,
        fontSize: aw.h <= 36 ? '9px' : awCompact ? '10px' : '11px',
        fontStyle: 'bold',
        color: COLORS.boneHex,
        align: 'center',
        wordWrap: { width: aw.w - 20 }
      }).setOrigin(0.5);
      panel.add([awTitle, awBody]);
    }

    // Optional Armory button only when layout verifies ample vertical clearance
    if (layout.armoryBtn) {
      const ab = layout.armoryBtn;
      const shopBtn = createButton(this, {
        x: ab.x + ab.w / 2,
        y: ab.y + ab.h / 2,
        width: ab.w,
        height: ab.h,
        label: 'VISIT ARMORY / UPGRADES',
        icon: 'icon_shop',
        variant: 'amber',
        fontSize: isLandscape ? 12 : 13,
        onClick: () => this.scene.start('ShopScene')
      });
      panel.add(shopBtn);
    }

    // Next mission button (campaign victory only)
    if (nextMission && layout.nextBtn) {
      const nb = layout.nextBtn;
      const nextBtn = createButton(this, {
        x: nb.x + nb.w / 2,
        y: nb.y + nb.h / 2,
        width: nb.w,
        height: nb.h,
        label: `NEXT: ${nextMission.title}`,
        icon: 'icon_play',
        variant: 'success',
        fontSize: isLandscape ? 13 : compact ? 14 : 16,
        onClick: () => this.scene.start('GameScene', { mode: 'campaign', mission: nextMission })
      });
      panel.add(nextBtn);
    }

    // Primary action row: RETRY / REPLAY + MAIN MENU
    const rb = layout.retryBtn;
    const mb = layout.mainMenuBtn;

    const retryBtn = createButton(this, {
      x: rb.x + rb.w / 2,
      y: rb.y + rb.h / 2,
      width: rb.w,
      height: rb.h,
      label: nextMission ? 'REPLAY' : 'RETRY',
      icon: 'icon_restart',
      variant: nextMission ? 'secondary' : 'primary',
      fontSize: nextMission ? (isLandscape ? 13 : 15) : (isLandscape ? 15 : 17),
      onClick: () => this._retry()
    });

    const menuBtn = createButton(this, {
      x: mb.x + mb.w / 2,
      y: mb.y + mb.h / 2,
      width: mb.w,
      height: mb.h,
      label: 'MAIN MENU',
      icon: 'icon_home',
      variant: nextMission ? 'ghost' : 'secondary',
      fontSize: isLandscape ? 13 : nextMission ? 15 : 16,
      onClick: () => this.scene.start('MainMenuScene')
    });

    panel.add([retryBtn, menuBtn]);

    this.content.add(panel);

    panel.setScale(0.95);
    panel.setAlpha(0);
    this.tweens.add({
      targets: panel,
      scale: 1,
      alpha: 1,
      duration: 240,
      ease: 'Cubic.easeOut'
    });
  }

  _retry() {
    if (this.summary.mode === 'campaign' && this.summary.mission) {
      this.scene.start('GameScene', { mode: 'campaign', mission: this.summary.mission });
    } else {
      const mapId = this.summary.mapId || this.saveManager?.getData?.().selectedMap || 'city';
      this.scene.start('GameScene', { mode: 'survival', mapId });
    }
  }
}

export default GameOverScene;
