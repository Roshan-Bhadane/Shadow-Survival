import { CAMPAIGN_MISSIONS, COLORS, FONTS, MAPS } from '../config.js';
import {
  createButton,
  createIconButton,
  drawHorrorBackdrop,
  drawPanel,
  hasTexture,
  isCompactViewport
} from '../ui/MenuUI.js';

export class CampaignScene extends Phaser.Scene {
  constructor() {
    super('CampaignScene');
    this.backdrop = null;
    this.content = null;
    this.scrollContainer = null;
    this.scrollY = 0;
    this.maxScroll = 0;
    this._dragCleanups = [];
  }

  create() {
    this.saveManager = this.registry.get('saveManager');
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
    const completed = new Set(data.completedMissions || []);

    this.backdrop = drawHorrorBackdrop(this, width, height, {
      accentColor: COLORS.amber,
      secondaryColor: COLORS.blood
    });

    this.content = this.add.container(0, 0);

    // Header bar
    const headerH = compact ? 64 : 74;
    const headerGfx = this.add.graphics();
    headerGfx.fillStyle(0x0b0d12, 0.92);
    headerGfx.fillRect(0, 0, width, headerH);
    headerGfx.fillStyle(COLORS.amber, 0.45);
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

    const title = this.add.text(width / 2, headerH / 2 - (compact ? 7 : 8), 'CAMPAIGN OPERATIONS', {
      fontFamily: FONTS.display,
      fontSize: compact ? '20px' : '26px',
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: compact ? 1.5 : 3
    }).setOrigin(0.5);
    const sub = this.add.text(width / 2, headerH / 2 + (compact ? 13 : 15), `${completed.size} / ${CAMPAIGN_MISSIONS.length} MISSIONS CLEARED`, {
      fontFamily: FONTS.body,
      fontSize: '11px',
      fontStyle: 'bold',
      color: COLORS.amberHex,
      letterSpacing: 1
    }).setOrigin(0.5);
    this.content.add([title, sub]);

    // Grid layout inside masked scroll area
    const listTop = headerH + 16;
    const listH = Math.max(200, height - listTop - 16);
    this.listBaseY = listTop;

    const cols = width >= 1020 ? 3 : width >= 620 ? 2 : 1;
    const outerPad = compact ? 14 : 28;
    const gap = compact ? 12 : 18;
    const gridW = Math.min(width - outerPad * 2, 1120);
    const cardW = Math.floor((gridW - gap * (cols - 1)) / cols);
    const cardH = compact ? 158 : 196;
    const startX = width / 2 - gridW / 2;

    this.scrollContainer = this.add.container(0, listTop);
    const maskGfx = this.make.graphics({ add: false });
    maskGfx.fillRect(0, listTop, width, listH);
    this.scrollContainer.setMask(maskGfx.createGeometryMask());

    CAMPAIGN_MISSIONS.forEach((mission, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = startX + col * (cardW + gap) + cardW / 2;
      const cy = row * (cardH + gap) + cardH / 2;

      const isCompleted = completed.has(mission.id);
      const prevMission = idx > 0 ? CAMPAIGN_MISSIONS[idx - 1] : null;
      const isUnlocked = idx === 0 || isCompleted || (prevMission && completed.has(prevMission.id));
      const mapDef = MAPS.find((m) => m.id === mission.mapId) || MAPS[0];

      const card = this.add.container(cx, cy);
      const bg = this.add.graphics();
      const borderCol = isCompleted
        ? COLORS.green
        : isUnlocked
          ? (mission.bossWave ? COLORS.danger : mapDef.accentColor || COLORS.amber)
          : 0x3b4048;

      drawPanel(
        bg,
        -cardW / 2,
        -cardH / 2,
        cardW,
        cardH,
        borderCol,
        10,
        isUnlocked ? 0x111419 : 0x0c0e12,
        isUnlocked ? 0.94 : 0.78,
        isUnlocked ? 0.85 : 0.5,
        isUnlocked ? 1.8 : 1.2
      );
      card.add(bg);

      // Top badge strip
      const idxText = this.add.text(-cardW / 2 + 16, -cardH / 2 + 14, `OP-0${mission.index}`, {
        fontFamily: FONTS.display,
        fontSize: '12px',
        fontStyle: 'bold',
        color: isUnlocked ? (mapDef.accentHex || COLORS.amberHex) : '#6c757d',
        letterSpacing: 1
      }).setOrigin(0, 0);
      card.add(idxText);

      // Status / Boss badge top-right
      const statusLabel = isCompleted ? 'CLEARED' : !isUnlocked ? 'LOCKED' : mission.bossWave ? 'BOSS OP' : mapDef.id.toUpperCase();
      const statusColor = isCompleted ? COLORS.greenHex : !isUnlocked ? '#868e96' : mission.bossWave ? COLORS.dangerHex : COLORS.steelHex;
      const statusText = this.add.text(cardW / 2 - 16, -cardH / 2 + 14, statusLabel, {
        fontFamily: FONTS.display,
        fontSize: '11px',
        fontStyle: 'bold',
        color: statusColor,
        letterSpacing: 1
      }).setOrigin(1, 0);
      card.add(statusText);

      if (mission.bossWave && hasTexture(this, 'icon_boss')) {
        const bIcon = this.add.image(cardW / 2 - 22 - statusText.width, -cardH / 2 + 20, 'icon_boss')
          .setDisplaySize(14, 14)
          .setTint(isUnlocked ? COLORS.danger : 0x6c757d);
        card.add(bIcon);
      }

      // Mission title
      const mTitle = this.add.text(-cardW / 2 + 16, -cardH / 2 + (compact ? 36 : 42), mission.title, {
        fontFamily: FONTS.display,
        fontSize: compact ? '18px' : '21px',
        fontStyle: 'bold',
        color: isUnlocked ? COLORS.boneHex : '#6c757d',
        letterSpacing: 1
      }).setOrigin(0, 0);
      card.add(mTitle);

      // Briefing
      const brief = this.add.text(-cardW / 2 + 16, -cardH / 2 + (compact ? 62 : 74), mission.briefing, {
        fontFamily: FONTS.body,
        fontSize: compact ? '11px' : '12px',
        color: isUnlocked ? '#ced4da' : '#5c6370',
        wordWrap: { width: cardW - 32 },
        lineSpacing: 3
      }).setOrigin(0, 0);
      card.add(brief);

      // Reward & waves info above deploy button
      const metaY = cardH / 2 - (compact ? 58 : 66);
      const waveMeta = this.add.text(-cardW / 2 + 16, metaY, `${mission.wavesToClear} WAVES  •  ${mapDef.name}`, {
        fontFamily: FONTS.body,
        fontSize: '10px',
        fontStyle: 'bold',
        color: isUnlocked ? '#adb5bd' : '#5c6370'
      }).setOrigin(0, 0.5);
      const rewardTxt = this.add.text(cardW / 2 - 16, metaY, `+${mission.rewardCoins} COINS`, {
        fontFamily: FONTS.display,
        fontSize: '13px',
        fontStyle: 'bold',
        color: isUnlocked ? COLORS.goldHex : '#6c757d'
      }).setOrigin(1, 0.5);
      card.add([waveMeta, rewardTxt]);

      // Deploy button
      const deployBtn = createButton(this, {
        x: 0,
        y: cardH / 2 - 28,
        width: cardW - 28,
        height: 36,
        label: isCompleted ? 'REPLAY OP' : isUnlocked ? 'DEPLOY' : 'LOCKED',
        icon: isUnlocked ? 'icon_play' : 'icon_lock',
        variant: isCompleted ? 'success' : mission.bossWave && isUnlocked ? 'primary' : 'amber',
        disabled: !isUnlocked,
        fontSize: 14,
        radius: 6,
        onClick: () => {
          this.scene.start('GameScene', { mode: 'campaign', mission });
        }
      });
      card.add(deployBtn);

      this.scrollContainer.add(card);
    });

    const totalRows = Math.ceil(CAMPAIGN_MISSIONS.length / cols);
    const totalContentH = totalRows * (cardH + gap) - gap;
    this.maxScroll = Math.max(0, totalContentH - listH + 12);
    this.scrollY = Phaser.Math.Clamp(this.scrollY, 0, this.maxScroll);
    this.scrollContainer.y = listTop - this.scrollY;

    this.content.add(this.scrollContainer);

    // Touch drag scroll support when content exceeds viewport
    if (this.maxScroll > 0) {
      let dragging = false;
      let startY = 0;
      let startScroll = 0;
      const onDown = (p) => {
        if (p.y > headerH) {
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

export default CampaignScene;
