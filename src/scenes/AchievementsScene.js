import { COLORS, FONTS } from '../config.js';
import {
  createIconButton,
  drawHorrorBackdrop,
  drawPanel,
  formatNumber,
  formatTime,
  hasTexture,
  isCompactViewport
} from '../ui/MenuUI.js';

export class AchievementsScene extends Phaser.Scene {
  constructor() {
    super('AchievementsScene');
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
    const data = this.saveManager ? this.saveManager.getData() : {};
    const list = this.achievementManager ? this.achievementManager.getAllWithStatus() : [];
    const unlockedCount = list.filter((a) => a.unlocked).length;

    this.backdrop = drawHorrorBackdrop(this, width, height, {
      accentColor: COLORS.gold,
      secondaryColor: COLORS.blood
    });

    this.content = this.add.container(0, 0);

    // Header
    const headerH = compact ? 64 : 74;
    const headerGfx = this.add.graphics();
    headerGfx.fillStyle(0x0b0d12, 0.94);
    headerGfx.fillRect(0, 0, width, headerH);
    headerGfx.fillStyle(COLORS.gold, 0.5);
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

    const title = this.add.text(width / 2, headerH / 2 - 8, 'ACHIEVEMENTS', {
      fontFamily: FONTS.display,
      fontSize: compact ? '20px' : '26px',
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: compact ? 1.5 : 3
    }).setOrigin(0.5);
    const sub = this.add.text(width / 2, headerH / 2 + 13, `${unlockedCount} / ${list.length} UNLOCKED`, {
      fontFamily: FONTS.body,
      fontSize: '11px',
      fontStyle: 'bold',
      color: COLORS.goldHex,
      letterSpacing: 1
    }).setOrigin(0.5);
    this.content.add([title, sub]);

    // Career totals strip
    const outerPad = compact ? 14 : 28;
    const gridW = Math.min(width - outerPad * 2, 1080);
    const stripY = headerH + 12;
    const stripH = compact ? 52 : 58;

    const totalsPanel = this.add.container(width / 2, stripY + stripH / 2);
    const tGfx = this.add.graphics();
    drawPanel(tGfx, -gridW / 2, -stripH / 2, gridW, stripH, 0x495057, 8, 0x111419, 0.92, 0.72, 1.4);
    totalsPanel.add(tGfx);

    const totals = [
      { label: 'RUNS', value: formatNumber(data.totalRuns || 0), color: COLORS.boneHex },
      { label: 'KILLS', value: formatNumber(data.totalKills || 0), color: COLORS.dangerHex },
      { label: 'BOSSES', value: String(data.totalBossesKilled || 0), color: '#ff8a4c' },
      { label: 'BEST TIME', value: formatTime(data.bestSurvivalSec || 0), color: COLORS.cyanHex },
      { label: 'COINS EARNED', value: formatNumber(data.totalCoinsEarned || 0), color: COLORS.goldHex }
    ];

    const tColW = gridW / totals.length;
    totals.forEach((t, i) => {
      const cx = -gridW / 2 + i * tColW + tColW / 2;
      if (i > 0) {
        tGfx.lineStyle(1, 0x3b4048, 0.5);
        tGfx.beginPath();
        tGfx.moveTo(cx - tColW / 2, -stripH / 2 + 10);
        tGfx.lineTo(cx - tColW / 2, stripH / 2 - 10);
        tGfx.strokePath();
      }
      const lbl = this.add.text(cx, -11, compact ? t.label.replace(' EARNED', '') : t.label, {
        fontFamily: FONTS.body,
        fontSize: compact ? '8px' : '10px',
        fontStyle: 'bold',
        color: '#adb5bd'
      }).setOrigin(0.5);
      const val = this.add.text(cx, 10, t.value, {
        fontFamily: FONTS.display,
        fontSize: compact ? '14px' : '18px',
        fontStyle: 'bold',
        color: t.color
      }).setOrigin(0.5);
      totalsPanel.add([lbl, val]);
    });
    this.content.add(totalsPanel);

    // Scrollable achievement grid
    const listTop = stripY + stripH + 14;
    const listH = Math.max(200, height - listTop - 12);
    this.listBaseY = listTop;

    const cols = width >= 940 ? 3 : width >= 620 ? 2 : 1;
    const gap = compact ? 10 : 11;
    const cardW = Math.floor((gridW - gap * (cols - 1)) / cols);
    const cardH = compact ? 88 : 92;
    const startX = width / 2 - gridW / 2;

    this.scrollContainer = this.add.container(0, listTop);
    const maskGfx = this.make.graphics({ add: false });
    maskGfx.fillRect(0, listTop, width, listH);
    this.scrollContainer.setMask(maskGfx.createGeometryMask());

    list.forEach((ach, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = startX + col * (cardW + gap);
      const cy = row * (cardH + gap);

      const card = this.add.container(cx, cy);
      const bg = this.add.graphics();
      const accentColor = Phaser.Display.Color.HexStringToColor(ach.color || '#ffd43b').color;
      drawPanel(
        bg,
        0,
        0,
        cardW,
        cardH,
        ach.unlocked ? accentColor : 0x3b4048,
        9,
        ach.unlocked ? 0x17181c : 0x0e1014,
        ach.unlocked ? 0.96 : 0.82,
        ach.unlocked ? 0.9 : 0.55,
        ach.unlocked ? 2 : 1.2
      );
      card.add(bg);

      // Icon container box
      const iconBoxGfx = this.add.graphics();
      drawPanel(
        iconBoxGfx,
        14,
        cardH / 2 - 22,
        44,
        44,
        ach.unlocked ? accentColor : 0x3b4048,
        8,
        0x090b0f,
        0.95,
        0.8,
        1.2
      );
      card.add(iconBoxGfx);

      const iconKey = ach.unlocked ? ach.icon : (hasTexture(this, 'icon_lock') ? 'icon_lock' : ach.icon);
      if (hasTexture(this, iconKey)) {
        const ic = this.add.image(36, cardH / 2, iconKey).setDisplaySize(24, 24);
        if (iconKey !== 'pickup_coin') {
          ic.setTint(ach.unlocked ? accentColor : 0x6c757d);
        } else if (!ach.unlocked) {
          ic.setAlpha(0.35);
        }
        card.add(ic);
      }

      // Text column
      const textX = 76;
      const textW = cardW - textX - 16;

      const aTitle = this.add.text(textX, 16, ach.title, {
        fontFamily: FONTS.display,
        fontSize: compact ? '15px' : '16px',
        fontStyle: 'bold',
        color: ach.unlocked ? ach.color : '#adb5bd',
        letterSpacing: 1
      }).setOrigin(0, 0);

      const aDesc = this.add.text(textX, 38, ach.description, {
        fontFamily: FONTS.body,
        fontSize: '11px',
        color: ach.unlocked ? COLORS.boneHex : '#6c757d',
        wordWrap: { width: textW }
      }).setOrigin(0, 0);

      const statusTxt = this.add.text(cardW - 14, 18, ach.unlocked ? 'DONE' : `${Math.floor(ach.current)} / ${ach.target}`, {
        fontFamily: FONTS.display,
        fontSize: '11px',
        fontStyle: 'bold',
        color: ach.unlocked ? COLORS.greenHex : '#adb5bd'
      }).setOrigin(1, 0);

      card.add([aTitle, aDesc, statusTxt]);

      // Progress bar
      const barY = cardH - 18;
      const barGfx = this.add.graphics();
      barGfx.fillStyle(0x090b0f, 0.95);
      barGfx.fillRoundedRect(textX, barY, textW, 8, 4);
      if (ach.progress > 0) {
        barGfx.fillStyle(ach.unlocked ? COLORS.green : accentColor, 0.92);
        barGfx.fillRoundedRect(textX + 1, barY + 1, Math.max(4, (textW - 2) * ach.progress), 6, 3);
      }
      card.add(barGfx);

      this.scrollContainer.add(card);
    });

    const totalRows = Math.ceil(list.length / cols);
    const totalContentH = totalRows * (cardH + gap) - gap;
    this.maxScroll = Math.max(0, totalContentH - listH + 12);
    this.scrollY = Phaser.Math.Clamp(this.scrollY, 0, this.maxScroll);
    this.scrollContainer.y = listTop - this.scrollY;

    this.content.add(this.scrollContainer);

    // Touch drag scroll
    if (this.maxScroll > 0) {
      let dragging = false;
      let startY = 0;
      let startScroll = 0;
      const onDown = (p) => {
        if (p.y > listTop) {
          dragging = true;
          startY = p.y;
          startScroll = this.scrollY;
        }
      };
      const onMove = (p) => {
        if (!dragging || !p.isDown) return;
        const delta = startY - p.y;
        if (Math.abs(delta) > 6) {
          this.scrollY = Phaser.Math.Clamp(startScroll + delta, 0, this.maxScroll);
          this.scrollContainer.y = listTop - this.scrollY;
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
}

export default AchievementsScene;
