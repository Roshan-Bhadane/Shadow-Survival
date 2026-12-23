import { CAMPAIGN_MISSIONS, COLORS, FONTS } from '../config.js';
import {
  createButton,
  drawHorrorBackdrop,
  drawPanel,
  formatNumber,
  formatTime,
  isCompactViewport
} from '../ui/MenuUI.js';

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
    const compact = isCompactViewport(width, height);
    const s = this.summary;
    const victory = Boolean(s.victory);
    const accent = victory ? COLORS.green : COLORS.blood;
    const accentHex = victory ? COLORS.greenHex : COLORS.dangerHex;
    const nextMission = victory ? this._getNextMission() : null;
    const newlyUnlocked = Array.isArray(s.newAchievements || s.newlyUnlocked)
      ? (s.newAchievements || s.newlyUnlocked)
      : [];
    const isNewBest = Boolean(s.isNewBest || s.isNewRecord);

    this.backdrop = drawHorrorBackdrop(this, width, height, {
      accentColor: accent,
      secondaryColor: victory ? COLORS.gold : COLORS.amber
    });

    this.content = this.add.container(0, 0);

    const cardW = Math.min(width - 28, compact ? 360 : 540);
    const hasAwards = newlyUnlocked.length > 0;
    const cardH = Math.min(height - 32, compact ? (hasAwards ? 580 : 510) : (hasAwards ? 560 : 480));
    const panel = this.add.container(width / 2, height / 2);

    const bg = this.add.graphics();
    drawPanel(bg, -cardW / 2, -cardH / 2, cardW, cardH, accent, 12, 0x111419, 0.96, 0.9, 2);
    panel.add(bg);

    let y = -cardH / 2 + (compact ? 22 : 28);

    // Header
    const heading = victory ? 'MISSION COMPLETE' : 'YOU DIED';
    const title = this.add.text(0, y, heading, {
      fontFamily: FONTS.display,
      fontSize: compact ? '30px' : '42px',
      fontStyle: 'bold',
      color: accentHex,
      letterSpacing: compact ? 2.5 : 4,
      stroke: '#06070a',
      strokeThickness: 4
    }).setOrigin(0.5, 0);
    panel.add(title);
    y += title.height + 6;

    const subtitleText = s.mission?.title
      ? `${s.mission.title}${victory ? ' — SECTOR SECURED' : ' — DEPLOYMENT FAILED'}`
      : victory
        ? 'OUTBREAK CONTAINED'
        : 'THE HORDE OVERWHELMED YOU';
    const subtitle = this.add.text(0, y, subtitleText, {
      fontFamily: FONTS.body,
      fontSize: compact ? '11px' : '12px',
      fontStyle: 'bold',
      color: '#ced4da',
      align: 'center',
      wordWrap: { width: cardW - 36 },
      letterSpacing: 1
    }).setOrigin(0.5, 0);
    panel.add(subtitle);
    y += subtitle.height + (isNewBest ? 10 : 16);

    if (isNewBest) {
      const badgeGfx = this.add.graphics();
      drawPanel(badgeGfx, -88, y, 176, 26, COLORS.gold, 13, 0x332707, 0.96, 0.9, 1.5);
      panel.add(badgeGfx);
      const badgeTxt = this.add.text(0, y + 13, '★ NEW BEST RECORD ★', {
        fontFamily: FONTS.display,
        fontSize: '12px',
        fontStyle: 'bold',
        color: COLORS.goldHex,
        letterSpacing: 1
      }).setOrigin(0.5);
      panel.add(badgeTxt);
      y += 38;
    }

    // Stat grid (3 cols on desktop, 2 cols on compact mobile)
    const stats = [
      { label: 'SURVIVAL TIME', value: formatTime(s.survivalSec ?? 0), color: COLORS.cyanHex },
      { label: 'WAVES', value: String(s.wavesSurvived ?? s.wave ?? 0), color: COLORS.amberHex },
      { label: 'ZOMBIES KILLED', value: formatNumber(s.kills ?? 0), color: COLORS.dangerHex },
      { label: 'BOSSES KILLED', value: String(s.bossesKilled ?? 0), color: '#ff8a4c' },
      { label: 'COINS EARNED', value: `+${formatNumber(s.coinsEarned ?? 0)}`, color: COLORS.goldHex },
      { label: 'SCORE', value: formatNumber(s.score ?? 0), color: COLORS.boneHex }
    ];

    const cols = compact ? 2 : 3;
    const rows = Math.ceil(stats.length / cols);
    const gridPad = compact ? 18 : 26;
    const cellGap = 10;
    const innerW = cardW - gridPad * 2;
    const cellW = Math.floor((innerW - cellGap * (cols - 1)) / cols);
    const cellH = compact ? 58 : 66;

    stats.forEach((st, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = -innerW / 2 + col * (cellW + cellGap);
      const cy = y + row * (cellH + cellGap);

      const cellGfx = this.add.graphics();
      drawPanel(cellGfx, cx, cy, cellW, cellH, 0x3b4048, 8, 0x0b0e13, 0.9, 0.65, 1);
      panel.add(cellGfx);

      const lbl = this.add.text(cx + cellW / 2, cy + 16, st.label, {
        fontFamily: FONTS.body,
        fontSize: compact ? '9px' : '10px',
        fontStyle: 'bold',
        color: '#adb5bd',
        letterSpacing: 0.7
      }).setOrigin(0.5);

      const val = this.add.text(cx + cellW / 2, cy + (compact ? 38 : 42), st.value, {
        fontFamily: FONTS.display,
        fontSize: compact ? '20px' : '24px',
        fontStyle: 'bold',
        color: st.color
      }).setOrigin(0.5);

      panel.add([lbl, val]);
    });

    y += rows * (cellH + cellGap) + 8;

    // Newly unlocked achievements
    if (hasAwards) {
      const awH = 56;
      const awGfx = this.add.graphics();
      drawPanel(awGfx, -innerW / 2, y, innerW, awH, COLORS.gold, 8, 0x211b09, 0.9, 0.8, 1.5);
      panel.add(awGfx);

      const awTitle = this.add.text(0, y + 15, `AWARDS UNLOCKED (${newlyUnlocked.length})`, {
        fontFamily: FONTS.display,
        fontSize: '12px',
        fontStyle: 'bold',
        color: COLORS.goldHex,
        letterSpacing: 1
      }).setOrigin(0.5);

      const names = newlyUnlocked.map((a) => (typeof a === 'string' ? a : a.title)).slice(0, 3).join('  •  ');
      const awBody = this.add.text(0, y + 36, names + (newlyUnlocked.length > 3 ? ` +${newlyUnlocked.length - 3}` : ''), {
        fontFamily: FONTS.body,
        fontSize: '11px',
        fontStyle: 'bold',
        color: COLORS.boneHex,
        align: 'center',
        wordWrap: { width: innerW - 24 }
      }).setOrigin(0.5);
      panel.add([awTitle, awBody]);
      y += awH + 14;
    } else {
      y += 6;
    }

    // Buttons at bottom of panel
    const btnBottomY = cardH / 2 - (compact ? 32 : 34);
    const btnH = compact ? 44 : 46;
    const btnGap = 10;

    if (nextMission) {
      const rowW = innerW;
      const halfW = Math.floor((rowW - btnGap) / 2);

      const nextBtn = createButton(this, {
        x: 0,
        y: btnBottomY - btnH - btnGap,
        width: rowW,
        height: btnH,
        label: `NEXT: ${nextMission.title}`,
        icon: 'icon_play',
        variant: 'success',
        fontSize: compact ? 14 : 16,
        onClick: () => this.scene.start('GameScene', { mode: 'campaign', mission: nextMission })
      });

      const retryBtn = createButton(this, {
        x: -halfW / 2 - btnGap / 2,
        y: btnBottomY,
        width: halfW,
        height: btnH,
        label: 'REPLAY',
        icon: 'icon_restart',
        variant: 'secondary',
        fontSize: 15,
        onClick: () => this._retry()
      });

      const menuBtn = createButton(this, {
        x: halfW / 2 + btnGap / 2,
        y: btnBottomY,
        width: halfW,
        height: btnH,
        label: 'MAIN MENU',
        icon: 'icon_home',
        variant: 'ghost',
        fontSize: 15,
        onClick: () => this.scene.start('MainMenuScene')
      });

      panel.add([nextBtn, retryBtn, menuBtn]);
    } else {
      const halfW = Math.floor((innerW - btnGap) / 2);

      const retryBtn = createButton(this, {
        x: -halfW / 2 - btnGap / 2,
        y: btnBottomY,
        width: halfW,
        height: btnH,
        label: 'RETRY',
        icon: 'icon_restart',
        variant: 'primary',
        fontSize: 17,
        onClick: () => this._retry()
      });

      const menuBtn = createButton(this, {
        x: halfW / 2 + btnGap / 2,
        y: btnBottomY,
        width: halfW,
        height: btnH,
        label: 'MAIN MENU',
        icon: 'icon_home',
        variant: 'secondary',
        fontSize: 16,
        onClick: () => this.scene.start('MainMenuScene')
      });

      panel.add([retryBtn, menuBtn]);
    }

    // Subtle bonus Armory link above buttons if space permits
    if (y < btnBottomY - (nextMission ? btnH * 2 + btnGap + 30 : btnH + 28)) {
      const shopBtn = createButton(this, {
        x: 0,
        y: btnBottomY - (nextMission ? btnH * 2 + btnGap * 2 + 2 : btnH + btnGap + 2),
        width: innerW,
        height: 36,
        label: 'VISIT ARMORY / UPGRADES',
        icon: 'icon_shop',
        variant: 'amber',
        fontSize: 13,
        onClick: () => this.scene.start('ShopScene')
      });
      panel.add(shopBtn);
    }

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
