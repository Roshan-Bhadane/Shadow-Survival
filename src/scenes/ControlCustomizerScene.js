import { COLORS, FONTS } from '../config.js';
import { readSafeAreaInsets } from '../utils/mobileLayout.js';
import {
  CONTROL_IDS,
  CONTROL_LIMITS,
  CONTROL_META,
  loadMobileControls,
  resetAllMobileControls,
  resetControlToDefault,
  resolveControlLayout,
  sanitizeMobileControls,
  saveMobileControls,
  snapControlPosition,
  toNormalizedPosition
} from '../systems/MobileControlsConfig.js';
import { createButton, drawHorrorBackdrop, drawPanel, playSfx, showToast } from '../ui/MenuUI.js';

const FIELD_META = {
  size: {
    label: 'SIZE',
    format: (v) => `${Math.round(v * 100)}%`
  },
  opacity: {
    label: 'OPACITY',
    format: (v) => `${Math.round(v * 100)}%`
  },
  sensitivity: {
    label: 'SENSITIVITY',
    format: (v) => `${v.toFixed(2)}×`
  },
  deadZone: {
    label: 'DEAD ZONE',
    format: (v) => `${Math.round(v * 100)}%`
  },
  maxResponse: {
    label: 'MAX RESPONSE',
    format: (v) => `${Math.round(v * 100)}%`
  },
  fireThreshold: {
    label: 'FIRE THRESH',
    format: (v) => `${Math.round(v * 100)}%`
  }
};

// Hit-test order (smaller/floating items take priority over large stick bases)
const HIT_PRIORITY = ['fireIndicator', 'scopeBtn', 'abilityBtn', 'reloadBtn', 'swapBtn', 'aimStick', 'moveStick'];

function roundToStep(value, step, min, max) {
  const clamped = Math.max(min, Math.min(max, value));
  if (!step || step <= 0) return clamped;
  const snapped = Math.round((clamped - min) / step) * step + min;
  return Math.round(Math.max(min, Math.min(max, snapped)) * 10000) / 10000;
}

function drawDashedLine(gfx, x1, y1, x2, y2, dash = 6, gap = 4, color = COLORS.amber, alpha = 0.8, lineWidth = 1.5) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return;
  const ux = dx / dist;
  const uy = dy / dist;

  gfx.lineStyle(lineWidth, color, alpha);
  let d = 0;
  while (d < dist) {
    const end = Math.min(dist, d + dash);
    gfx.beginPath();
    gfx.moveTo(x1 + ux * d, y1 + uy * d);
    gfx.lineTo(x1 + ux * end, y1 + uy * end);
    gfx.strokePath();
    d += dash + gap;
  }
}

function drawDashedRect(gfx, x, y, w, h, dash = 6, gap = 4, color = COLORS.amber, alpha = 0.85, lineWidth = 1.5) {
  drawDashedLine(gfx, x, y, x + w, y, dash, gap, color, alpha, lineWidth);
  drawDashedLine(gfx, x + w, y, x + w, y + h, dash, gap, color, alpha, lineWidth);
  drawDashedLine(gfx, x + w, y + h, x, y + h, dash, gap, color, alpha, lineWidth);
  drawDashedLine(gfx, x, y + h, x, y, dash, gap, color, alpha, lineWidth);
}

function drawDashedCircle(gfx, cx, cy, r, segments = 24, color = COLORS.amber, alpha = 0.8, lineWidth = 1.5) {
  if (r <= 1) return;
  gfx.lineStyle(lineWidth, color, alpha);
  const step = (Math.PI * 2) / segments;
  for (let i = 0; i < segments; i += 2) {
    const a0 = i * step;
    const a1 = a0 + step * 0.65;
    gfx.beginPath();
    gfx.arc(cx, cy, r, a0, a1, false);
    gfx.strokePath();
  }
}

function pointInRect(px, py, rect) {
  if (!rect) return false;
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

export class ControlCustomizerScene extends Phaser.Scene {
  constructor() {
    super('ControlCustomizerScene');
    this.returnTo = 'SettingsScene';
    this.saveManager = null;
    this.workingConfig = null;
    this.resolvedLayout = null;
    this.safeArea = { top: 0, right: 0, bottom: 0, left: 0 };

    this.selectedId = 'aimStick';
    this.drawerExpanded = true;

    this.dragPointerId = null;
    this.dragControlId = null;
    this.dragOffsetX = 0;
    this.dragOffsetY = 0;
    this.snapLines = { snapX: null, snapY: null };

    this.activeSlider = null; // { pointerId, field, render, trackX, trackW, min, max, step }
    this.sliderRefs = {}; // field -> { render }
    this.uiBlockRects = [];

    this.backdrop = null;
    this.arenaLayer = null;
    this.guideGfx = null;
    this.selectGfx = null;
    this.dragTag = null;
    this.controlViews = {};
    this.topBar = null;
    this.inspector = null;
    this._exitTimer = null;
    this._destroyed = false;
  }

  init(data = {}) {
    this.returnTo = data?.returnTo || 'SettingsScene';
    this.dragPointerId = null;
    this.dragControlId = null;
    this.activeSlider = null;
    this.snapLines = { snapX: null, snapY: null };
    this._destroyed = false;
  }

  create() {
    this.saveManager = this.registry.get('saveManager') || null;
    this.safeArea = readSafeAreaInsets();
    this.workingConfig = this._loadWorkingConfig();

    // Ensure multitouch works smoothly without breaking single-finger drag isolation
    if (this.input && typeof this.input.addPointer === 'function') {
      this.input.addPointer(2);
    }

    this.guideGfx = this.add.graphics().setDepth(10);
    this.selectGfx = this.add.graphics().setDepth(30);
    this.dragTag = this.add.text(0, 0, '', {
      fontFamily: FONTS.display,
      fontSize: '11px',
      fontStyle: 'bold',
      color: COLORS.amberHex,
      backgroundColor: '#0c0f14',
      padding: { x: 5, y: 2 }
    }).setOrigin(0.5, 1).setDepth(35).setVisible(false);

    this._createControlViews();
    this._rebuildAll();

    // Bind scene-level pointer listeners
    this._onPointerDown = (p) => this._handlePointerDown(p);
    this._onPointerMove = (p) => this._handlePointerMove(p);
    this._onPointerUp = (p) => this._handlePointerUp(p);
    this.input.on('pointerdown', this._onPointerDown);
    this.input.on('pointermove', this._onPointerMove);
    this.input.on('pointerup', this._onPointerUp);
    this.input.on('pointerupoutside', this._onPointerUp);

    // Resize listeners (preserve unsaved edits across rotations/resizes)
    this._onResize = () => {
      if (this._destroyed || !this.scene || !this.sys?.isActive()) return;
      this.safeArea = readSafeAreaInsets();
      this._rebuildAll();
    };
    this.scale.on('resize', this._onResize);

    this._onWindowResize = () => {
      if (this._destroyed || !this.sys?.isActive()) return;
      this.safeArea = readSafeAreaInsets();
      this._rebuildAll();
    };
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', this._onWindowResize);
    }

    this.events.once('shutdown', () => this._cleanup());
    this.events.once('destroy', () => this._cleanup());
  }

  _loadWorkingConfig() {
    if (this.saveManager && typeof this.saveManager.getMobileControls === 'function') {
      return sanitizeMobileControls(this.saveManager.getMobileControls());
    }
    return sanitizeMobileControls(loadMobileControls());
  }

  _cleanup() {
    if (this._destroyed) return;
    this._destroyed = true;

    if (this._exitTimer) {
      this._exitTimer.remove(false);
      this._exitTimer = null;
    }

    if (this.input) {
      if (this._onPointerDown) this.input.off('pointerdown', this._onPointerDown);
      if (this._onPointerMove) this.input.off('pointermove', this._onPointerMove);
      if (this._onPointerUp) {
        this.input.off('pointerup', this._onPointerUp);
        this.input.off('pointerupoutside', this._onPointerUp);
      }
    }

    if (this.scale && this._onResize) {
      this.scale.off('resize', this._onResize);
    }
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function' && this._onWindowResize) {
      window.removeEventListener('resize', this._onWindowResize);
    }

    this.dragPointerId = null;
    this.dragControlId = null;
    this.activeSlider = null;
    this.sliderRefs = {};
    this.uiBlockRects = [];

    if (this.backdrop) {
      this.backdrop.destroy();
      this.backdrop = null;
    }
    if (this.arenaLayer) {
      this.arenaLayer.destroy(true);
      this.arenaLayer = null;
    }
    if (this.topBar) {
      this.topBar.destroy(true);
      this.topBar = null;
    }
    if (this.inspector) {
      this.inspector.destroy(true);
      this.inspector = null;
    }
    for (const id of CONTROL_IDS) {
      if (this.controlViews[id]?.container) {
        this.controlViews[id].container.destroy(true);
      }
    }
    this.controlViews = {};
    if (this.guideGfx) {
      this.guideGfx.destroy();
      this.guideGfx = null;
    }
    if (this.selectGfx) {
      this.selectGfx.destroy();
      this.selectGfx = null;
    }
    if (this.dragTag) {
      this.dragTag.destroy();
      this.dragTag = null;
    }
  }

  _createControlViews() {
    for (const id of CONTROL_IDS) {
      const container = this.add.container(0, 0).setDepth(20 + HIT_PRIORITY.length - HIT_PRIORITY.indexOf(id));
      const gfx = this.add.graphics();
      container.add(gfx);

      const labelTop = this.add.text(0, 0, '', {
        fontFamily: FONTS.display,
        fontSize: '11px',
        fontStyle: 'bold',
        color: COLORS.boneHex,
        letterSpacing: 1
      }).setOrigin(0.5);

      const labelSub = this.add.text(0, 0, '', {
        fontFamily: FONTS.display,
        fontSize: '10px',
        fontStyle: 'bold',
        color: COLORS.amberHex,
        letterSpacing: 0.7
      }).setOrigin(0.5);

      container.add([labelTop, labelSub]);
      this.controlViews[id] = { container, gfx, labelTop, labelSub };
    }
  }

  _rebuildAll() {
    const w = this.scale.width;
    const h = this.scale.height;

    this._buildBackdrop(w, h);
    this._renderControls();
    this._buildTopBar(w, h);
    this._buildInspector(w, h);
    this._refreshUiBlockRects();
    this._drawGuidesAndSelection();
  }

  _buildBackdrop(w, h) {
    if (this.backdrop) {
      this.backdrop.destroy();
      this.backdrop = null;
    }
    if (this.arenaLayer) {
      this.arenaLayer.destroy(true);
      this.arenaLayer = null;
    }

    this.backdrop = drawHorrorBackdrop(this, w, h, {
      accentColor: COLORS.amber,
      secondaryColor: COLORS.blood,
      showEmbers: false,
      gridAlpha: 0.055,
      dimAlpha: 1
    });

    const layer = this.add.container(0, 0).setDepth(-40);
    const g = this.add.graphics();
    layer.add(g);

    // Subtle desaturated city arena blocks in background for spatial context
    const cx = w / 2;
    const cy = h / 2;
    g.fillStyle(0x161a22, 0.55);
    g.fillRoundedRect(cx - w * 0.28, cy - h * 0.24, w * 0.14, h * 0.16, 4);
    g.fillRoundedRect(cx + w * 0.15, cy - h * 0.22, w * 0.12, h * 0.18, 4);
    g.lineStyle(1, 0x2d3544, 0.6);
    g.strokeRoundedRect(cx - w * 0.28, cy - h * 0.24, w * 0.14, h * 0.16, 4);
    g.strokeRoundedRect(cx + w * 0.15, cy - h * 0.22, w * 0.12, h * 0.18, 4);

    // Center tactical crosshair & faint player silhouette
    g.lineStyle(1, 0x495057, 0.28);
    g.beginPath();
    g.moveTo(cx, 0);
    g.lineTo(cx, h);
    g.moveTo(0, cy);
    g.lineTo(w, cy);
    g.strokePath();

    // Player silhouette (top-down survivor with weapon pointing right)
    g.fillStyle(0x3a4352, 0.45);
    g.fillCircle(cx, cy, 16);
    g.lineStyle(2, 0x868e96, 0.35);
    g.strokeCircle(cx, cy, 16);
    g.fillStyle(0x6c757d, 0.35);
    g.fillRect(cx + 8, cy - 3, 22, 6);
    g.lineStyle(1, 0xf08c00, 0.18);
    g.strokeCircle(cx, cy, 56);

    // Faint reference outline for HUD weapon card position (helps avoid accidental overlap)
    const previewLayout = resolveControlLayout(w, h, this.safeArea, this.workingConfig);
    const wc = previewLayout.weaponCard;
    if (wc) {
      g.fillStyle(0x0f131a, 0.4);
      g.fillRoundedRect(wc.x, wc.y, wc.w, wc.h, 6);
      drawDashedRect(g, wc.x, wc.y, wc.w, wc.h, 5, 4, 0x5c6675, 0.42, 1);
      const wcLabel = this.add.text(wc.x + wc.w / 2, wc.y + wc.h / 2, 'WEAPON CARD AREA', {
        fontFamily: FONTS.display,
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#cbd5e1',
        letterSpacing: 0.9
      }).setOrigin(0.5);
      layer.add(wcLabel);
    }

    // Safe-area inset boundary dashed frame
    const s = this.safeArea;
    const insetX = s.left + 4;
    const insetY = s.top + 4;
    const insetW = Math.max(20, w - s.left - s.right - 8);
    const insetH = Math.max(20, h - s.top - s.bottom - 8);
    drawDashedRect(g, insetX, insetY, insetW, insetH, 8, 6, COLORS.cyan, 0.32, 1);

    // Subtle preview-only watermark
    const watermarkY = h < 460 ? h - s.bottom - 14 : cy + 78;
    const watermark = this.add.text(cx, watermarkY, 'PREVIEW ONLY — GAMEPLAY PAUSED', {
      fontFamily: FONTS.display,
      fontSize: h < 460 ? '11px' : '13px',
      fontStyle: 'bold',
      color: '#5a6270',
      letterSpacing: 2
    }).setOrigin(0.5).setAlpha(0.55);
    layer.add(watermark);

    this.arenaLayer = layer;
  }

  _renderControls() {
    const w = this.scale.width;
    const h = this.scale.height;
    this.resolvedLayout = resolveControlLayout(w, h, this.safeArea, this.workingConfig);
    const { controls, moveParams, aimParams } = this.resolvedLayout;

    // 1. Move Stick
    {
      const c = controls.moveStick;
      const view = this.controlViews.moveStick;
      const g = view.gfx;
      g.clear();
      view.container.setPosition(c.x, c.y);
      view.container.setAlpha(c.opacity);

      // Outer base ring
      g.fillStyle(0x0c1016, 0.58);
      g.fillCircle(0, 0, c.baseRadius);
      g.lineStyle(2, 0xadb5bd, 0.65);
      g.strokeCircle(0, 0, c.baseRadius);

      // Max response ring (shows peak speed envelope)
      const respR = Math.max(10, c.maxRadius * moveParams.maxResponse);
      g.lineStyle(1.5, COLORS.cyan, 0.5);
      g.strokeCircle(0, 0, respR);

      // Dead-zone ring
      const dzR = Math.max(5, c.maxRadius * moveParams.deadZone);
      g.fillStyle(COLORS.steel, 0.14);
      g.fillCircle(0, 0, dzR);
      drawDashedCircle(g, 0, 0, dzR, 18, COLORS.steel, 0.65, 1.2);

      // Cardinal crosshair ticks
      g.lineStyle(1, 0x868e96, 0.35);
      const t0 = c.baseRadius - 8;
      const t1 = c.baseRadius - 2;
      g.beginPath();
      g.moveTo(0, -t0); g.lineTo(0, -t1);
      g.moveTo(0, t0); g.lineTo(0, t1);
      g.moveTo(-t0, 0); g.lineTo(-t1, 0);
      g.moveTo(t0, 0); g.lineTo(t1, 0);
      g.strokePath();

      // Thumb
      g.fillStyle(0xdbe4f0, 0.42);
      g.fillCircle(0, 0, c.thumbRadius);
      g.lineStyle(2, COLORS.bone, 0.85);
      g.strokeCircle(0, 0, c.thumbRadius);

      view.labelTop.setText('MOVE').setPosition(0, -Math.round(c.baseRadius * 0.54)).setColor('#e8e6e1').setFontSize(Math.max(9, Math.round(11 * c.size)));
      view.labelSub.setText(`${Math.round(moveParams.sensitivity * 100)}%`).setPosition(0, Math.round(c.baseRadius * 0.56)).setColor(COLORS.cyanHex).setFontSize(Math.max(8, Math.round(9 * c.size)));
    }

    // 2. Aim / Fire Stick
    {
      const c = controls.aimStick;
      const view = this.controlViews.aimStick;
      const g = view.gfx;
      g.clear();
      view.container.setPosition(c.x, c.y);
      view.container.setAlpha(c.opacity);

      const fireR = Math.max(12, c.maxRadius * aimParams.fireThreshold);
      const dzR = Math.max(5, c.maxRadius * aimParams.deadZone);

      // Outer fire zone band (subtle crimson fill between fire threshold and base edge)
      g.fillStyle(COLORS.blood, 0.24);
      g.fillCircle(0, 0, c.baseRadius);
      g.fillStyle(0x11151d, 0.72);
      g.fillCircle(0, 0, fireR);

      // Outer rim
      g.lineStyle(2, COLORS.danger, 0.82);
      g.strokeCircle(0, 0, c.baseRadius);

      // Live fire-threshold ring
      drawDashedCircle(g, 0, 0, fireR, 24, COLORS.amber, 0.95, 2);

      // Dead-zone ring
      g.fillStyle(COLORS.amber, 0.12);
      g.fillCircle(0, 0, dzR);
      drawDashedCircle(g, 0, 0, dzR, 16, 0xadb5bd, 0.6, 1.2);

      // Thumb
      g.fillStyle(COLORS.amber, 0.35);
      g.fillCircle(0, 0, c.thumbRadius);
      g.lineStyle(2, COLORS.amber, 0.95);
      g.strokeCircle(0, 0, c.thumbRadius);

      view.labelTop.setText('FIRE').setPosition(0, -Math.round((c.baseRadius + fireR) / 2)).setColor('#ff8787').setFontSize(Math.max(8, Math.round(10 * c.size)));
      view.labelSub.setText('AIM').setPosition(0, Math.round(fireR * 0.62)).setColor(COLORS.amberHex).setFontSize(Math.max(8, Math.round(9 * c.size)));
    }

    // 3. Fire Indicator Badge
    {
      const c = controls.fireIndicator;
      const view = this.controlViews.fireIndicator;
      const g = view.gfx;
      g.clear();
      view.container.setPosition(c.x, c.y);
      view.container.setAlpha(c.opacity);

      const bw = c.width;
      const bh = c.height;
      const rad = Math.min(8, Math.floor(bh / 2));
      g.fillStyle(0x101319, 0.92);
      g.fillRoundedRect(-bw / 2, -bh / 2, bw, bh, rad);
      // Left half amber AIM accent, right half crimson FIRE accent
      g.fillStyle(COLORS.amber, 0.22);
      g.fillRoundedRect(-bw / 2 + 1, -bh / 2 + 1, bw / 2 - 1, bh - 2, { tl: rad, bl: rad, tr: 0, br: 0 });
      g.fillStyle(COLORS.danger, 0.28);
      g.fillRoundedRect(0, -bh / 2 + 1, bw / 2 - 1, bh - 2, { tl: 0, bl: 0, tr: rad, br: rad });
      g.lineStyle(1.5, COLORS.amber, 0.8);
      g.strokeRoundedRect(-bw / 2, -bh / 2, bw, bh, rad);

      view.labelTop
        .setText('AIM / FIRE')
        .setPosition(0, 0)
        .setColor(COLORS.boneHex)
        .setFontSize(Math.max(8, Math.round(10 * c.size)));
      view.labelSub.setText('');
    }

    // 4. Reload Button
    {
      const c = controls.reloadBtn;
      const view = this.controlViews.reloadBtn;
      const g = view.gfx;
      g.clear();
      view.container.setPosition(c.x, c.y);
      view.container.setAlpha(c.opacity);

      g.fillStyle(0x16202e, 0.86);
      g.fillCircle(0, 0, c.radius);
      g.lineStyle(2, COLORS.cyan, 0.88);
      g.strokeCircle(0, 0, c.radius);
      // Subtle reload arc glyph
      g.lineStyle(1.5, COLORS.cyan, 0.55);
      g.beginPath();
      g.arc(0, 0, c.radius * 0.72, -Math.PI * 0.8, Math.PI * 0.55, false);
      g.strokePath();

      view.labelTop.setText('RLD').setPosition(0, -1).setColor(COLORS.cyanHex).setFontSize(Math.max(10, Math.round(13 * c.size)));
      view.labelSub.setText('');
    }

    // 5. Swap Button
    {
      const c = controls.swapBtn;
      const view = this.controlViews.swapBtn;
      const g = view.gfx;
      g.clear();
      view.container.setPosition(c.x, c.y);
      view.container.setAlpha(c.opacity);

      g.fillStyle(0x271c0c, 0.88);
      g.fillCircle(0, 0, c.radius);
      g.lineStyle(2, COLORS.amber, 0.9);
      g.strokeCircle(0, 0, c.radius);
      // Subtle outer ring accent
      g.lineStyle(1.2, COLORS.gold, 0.45);
      g.strokeCircle(0, 0, c.radius * 0.74);

      view.labelTop.setText('SWAP').setPosition(0, -1).setColor(COLORS.amberHex).setFontSize(Math.max(9, Math.round(11 * c.size)));
      view.labelSub.setText('');
    }

    // 6. Scope / Zoom Button
    {
      const c = controls.scopeBtn;
      const view = this.controlViews.scopeBtn;
      const g = view.gfx;
      g.clear();
      view.container.setPosition(c.x, c.y);
      view.container.setAlpha(c.opacity);

      const r = c.radius;
      g.fillStyle(0x16202b, 0.86);
      g.fillCircle(0, 0, r);
      g.lineStyle(2, COLORS.cyan, 0.88);
      g.strokeCircle(0, 0, r);

      // Tactical scope reticle glyph matching VirtualJoystick
      const icY = -Math.round(r * 0.2);
      const lensR = Math.max(5.5, r * 0.27);
      const tickIn = lensR - 1.5;
      const tickOut = lensR + Math.max(2.5, r * 0.12);

      g.lineStyle(1.6, COLORS.bone, 0.9);
      g.strokeCircle(0, icY, lensR);
      g.beginPath();
      g.moveTo(0, icY - tickOut); g.lineTo(0, icY - tickIn);
      g.moveTo(0, icY + tickIn); g.lineTo(0, icY + tickOut);
      g.moveTo(-tickOut, icY); g.lineTo(-tickIn, icY);
      g.moveTo(tickIn, icY); g.lineTo(tickOut, icY);
      g.strokePath();
      g.fillStyle(COLORS.cyan, 0.95);
      g.fillCircle(0, icY, Math.max(1.4, r * 0.065));

      view.labelTop
        .setText('1x')
        .setPosition(0, Math.round(r * 0.44))
        .setColor(COLORS.boneHex)
        .setFontSize(Math.max(9, Math.round(11 * c.size)));
      view.labelSub
        .setText('SCOPE')
        .setPosition(0, Math.round(r + 13))
        .setColor(COLORS.cyanHex)
        .setFontSize(Math.max(8, Math.round(9 * c.size)));
    }

    // 7. Ability Button
    {
      const c = controls.abilityBtn;
      const view = this.controlViews.abilityBtn;
      const g = view.gfx;
      g.clear();
      view.container.setPosition(c.x, c.y);
      view.container.setAlpha(c.opacity);

      const r = c.radius;
      // Outer glow halo matching VirtualJoystick ready state
      g.fillStyle(COLORS.cyan, 0.16);
      g.fillCircle(0, 0, r + 4);
      g.fillStyle(0x101824, 0.88);
      g.fillCircle(0, 0, r);
      g.lineStyle(2.1, COLORS.cyan, 0.94);
      g.strokeCircle(0, 0, r);
      g.lineStyle(1.1, COLORS.cyan, 0.4);
      g.strokeCircle(0, 0, Math.max(4, r - 3.5));

      // Tactical diamond pip matching VirtualJoystick ability button
      const py = -Math.round(r * 0.48);
      const pr = Math.max(2.2, r * 0.1);
      g.fillStyle(COLORS.cyan, 0.96);
      g.beginPath();
      g.moveTo(0, py - pr);
      g.lineTo(pr, py);
      g.lineTo(0, py + pr);
      g.lineTo(-pr, py);
      g.closePath();
      g.fillPath();

      view.labelTop
        .setText('SKILL')
        .setPosition(0, Math.round(r * 0.08))
        .setColor(COLORS.cyanHex)
        .setFontSize(Math.max(8, Math.round(10 * c.size)));
      view.labelSub
        .setText('ABILITY')
        .setPosition(0, Math.round(r + 13))
        .setColor(COLORS.cyanHex)
        .setFontSize(Math.max(8, Math.round(9 * c.size)));
    }
  }

  _drawGuidesAndSelection() {
    if (!this.guideGfx || !this.selectGfx || !this.resolvedLayout) return;
    const w = this.scale.width;
    const h = this.scale.height;

    this.guideGfx.clear();
    if (this.snapLines.snapX !== null) {
      drawDashedLine(this.guideGfx, this.snapLines.snapX, 0, this.snapLines.snapX, h, 5, 4, COLORS.cyan, 0.85, 1.5);
    }
    if (this.snapLines.snapY !== null) {
      drawDashedLine(this.guideGfx, 0, this.snapLines.snapY, w, this.snapLines.snapY, 5, 4, COLORS.cyan, 0.85, 1.5);
    }

    this.selectGfx.clear();
    const sel = this.resolvedLayout.controls[this.selectedId];
    if (!sel) {
      this.dragTag.setVisible(false);
      return;
    }

    const pad = 6;
    const boxW = this.selectedId === 'fireIndicator' ? sel.width + pad * 2 : sel.radius * 2 + pad * 2;
    const boxH = this.selectedId === 'fireIndicator' ? sel.height + pad * 2 : sel.radius * 2 + pad * 2;
    const bx = sel.x - boxW / 2;
    const by = sel.y - boxH / 2;

    const isDragging = this.dragControlId === this.selectedId;
    const col = isDragging ? COLORS.gold : COLORS.amber;

    drawDashedRect(this.selectGfx, bx, by, boxW, boxH, 6, 4, col, isDragging ? 0.98 : 0.88, isDragging ? 2 : 1.5);

    // Crisp tactical corner brackets
    const tick = Math.min(12, Math.round(Math.min(boxW, boxH) * 0.25));
    this.selectGfx.lineStyle(2.5, col, 1);
    const drawCorner = (x, y, dx, dy) => {
      this.selectGfx.beginPath();
      this.selectGfx.moveTo(x + dx, y);
      this.selectGfx.lineTo(x, y);
      this.selectGfx.lineTo(x, y + dy);
      this.selectGfx.strokePath();
    };
    drawCorner(bx, by, tick, tick);
    drawCorner(bx + boxW, by, -tick, tick);
    drawCorner(bx, by + boxH, tick, -tick);
    drawCorner(bx + boxW, by + boxH, -tick, -tick);

    // Show live coordinates/size tag while dragging
    if (isDragging) {
      const pctX = Math.round((sel.x / Math.max(1, w)) * 100);
      const pctY = Math.round((sel.y / Math.max(1, h)) * 100);
      this.dragTag.setText(`${CONTROL_META[this.selectedId].shortLabel}  X:${pctX}%  Y:${pctY}%`);
      const tagY = by - 6 > 48 ? by - 6 : by + boxH + 18;
      this.dragTag.setPosition(
        Math.max(64, Math.min(w - 64, sel.x)),
        tagY
      );
      this.dragTag.setVisible(true);
    } else {
      this.dragTag.setVisible(false);
    }
  }

  _buildTopBar(w, h) {
    if (this.topBar) {
      this.topBar.destroy(true);
      this.topBar = null;
    }

    const s = this.safeArea;
    const compact = w < 640 || h < 460;
    const barH = compact ? 42 : 50;
    const barY = s.top + 6;
    const availW = Math.max(280, w - s.left - s.right - 16);
    const barX = s.left + 8;

    const container = this.add.container(0, 0).setDepth(100);
    const bg = this.add.graphics();
    drawPanel(bg, barX, barY, availW, barH, 0x3b4048, 8, 0x0d1117, 0.94, 0.85, 1.2);
    container.add(bg);

    const gap = compact ? 5 : 8;
    const padX = compact ? 6 : 10;
    const btnH = barH - 12;
    const btnY = barY + barH / 2;
    const fontSize = compact ? 11 : 13;

    const showTitle = availW >= 740;
    let cursorX = barX + padX;
    if (showTitle) {
      const title = this.add.text(cursorX + 4, btnY, 'CONTROL LAYOUT', {
        fontFamily: FONTS.display,
        fontSize: '15px',
        fontStyle: 'bold',
        color: COLORS.amberHex,
        letterSpacing: 1.4
      }).setOrigin(0, 0.5);
      container.add(title);
      cursorX += Math.max(128, title.width + 18);
    }

    const btnAreaW = barX + availW - padX - cursorX;
    const specs = [
      { label: compact ? 'CANCEL' : 'CANCEL', variant: 'ghost', onClick: () => this._handleCancel() },
      { label: compact ? 'RST CTRL' : 'RESET CTRL', variant: 'secondary', onClick: () => this._handleResetSelected() },
      { label: compact ? 'RST ALL' : 'RESET ALL', variant: 'danger', onClick: () => this._handleResetAll() },
      { label: compact ? 'SAVE' : 'SAVE LAYOUT', variant: 'success', onClick: () => this._handleSave() }
    ];

    const weights = showTitle ? [0.9, 1.05, 1.0, 1.15] : [0.92, 1.04, 1.0, 1.14];
    const totalW = weights.reduce((a, b) => a + b, 0);
    const usable = btnAreaW - gap * (specs.length - 1);

    specs.forEach((spec, idx) => {
      const bw = Math.floor((usable * weights[idx]) / totalW);
      const bx = cursorX + bw / 2;
      const btn = createButton(this, {
        x: bx,
        y: btnY,
        width: bw,
        height: btnH,
        label: spec.label,
        variant: spec.variant,
        fontSize,
        radius: 6,
        paddingX: 6,
        onClick: spec.onClick
      });
      container.add(btn);
      cursorX += bw + gap;
    });

    this.topBar = container;
    this.topBarRect = { x: barX, y: barY, w: availW, h: barH };
  }

  _computeInspectorRect(w, h) {
    const s = this.safeArea;
    const topBottom = this.topBarRect ? this.topBarRect.y + this.topBarRect.h : s.top + 52;
    const meta = CONTROL_META[this.selectedId];
    const fieldCount = meta.configurableFields.length;
    const isShortLandscape = w > h && h < 460;
    const isPortrait = h > w;

    if (!this.drawerExpanded) {
      const chipW = Math.min(220, w - s.left - s.right - 20);
      const chipH = 34;
      return {
        x: Math.round(s.left + (w - s.left - s.right - chipW) / 2),
        y: topBottom + 6,
        w: chipW,
        h: chipH,
        cols: 1,
        headerH: chipH
      };
    }

    if (isShortLandscape) {
      // Compact 2-column inspector docked top-center so both lower joysticks remain fully unobstructed
      const cols = fieldCount > 2 ? 2 : fieldCount;
      const rows = Math.ceil(fieldCount / cols);
      const panelW = Math.min(w - s.left - s.right - 28, cols === 2 ? 430 : 340);
      const headerH = 30;
      const rowH = 34;
      const padY = 6;
      const panelH = headerH + rows * rowH + padY * 2;
      return {
        x: Math.round(s.left + (w - s.left - s.right - panelW) / 2),
        y: topBottom + 6,
        w: panelW,
        h: panelH,
        cols,
        headerH,
        rowH,
        padY
      };
    }

    if (isPortrait) {
      const cols = fieldCount > 2 ? 2 : 1;
      const rows = Math.ceil(fieldCount / cols);
      const panelW = Math.min(w - s.left - s.right - 20, 340);
      const headerH = 34;
      const rowH = 38;
      const padY = 8;
      const panelH = headerH + rows * rowH + padY * 2;
      const sel = this.resolvedLayout?.controls[this.selectedId];
      const selInTopHalf = sel ? sel.y < h * 0.45 : false;
      const panelY = selInTopHalf
        ? Math.round(h - s.bottom - panelH - 12)
        : topBottom + 10;
      return {
        x: Math.round(s.left + (w - s.left - s.right - panelW) / 2),
        y: panelY,
        w: panelW,
        h: panelH,
        cols,
        headerH,
        rowH,
        padY
      };
    }

    // Desktop / tablet landscape: dock opposite selected control horizontally
    const sel = this.resolvedLayout?.controls[this.selectedId];
    const selOnRight = sel ? sel.x >= w * 0.5 : true;
    const panelW = 290;
    const headerH = 36;
    const rowH = 44;
    const padY = 10;
    const panelH = headerH + fieldCount * rowH + padY * 2;
    const panelX = selOnRight ? s.left + 16 : w - s.right - panelW - 16;
    const panelY = Math.max(topBottom + 12, Math.round(h * 0.5 - panelH * 0.5));
    return {
      x: panelX,
      y: panelY,
      w: panelW,
      h: panelH,
      cols: 1,
      headerH,
      rowH,
      padY
    };
  }

  _buildInspector(w, h) {
    if (this.inspector) {
      this.inspector.destroy(true);
      this.inspector = null;
    }
    this.sliderRefs = {};

    const rect = this._computeInspectorRect(w, h);
    this.inspectorRect = rect;

    const meta = CONTROL_META[this.selectedId];
    const cfg = this.workingConfig.controls[this.selectedId];

    const container = this.add.container(0, 0).setDepth(110);
    const bg = this.add.graphics();
    drawPanel(bg, rect.x, rect.y, rect.w, rect.h, COLORS.amber, 8, 0x0d1117, 0.93, 0.72, 1.2);
    container.add(bg);

    // Header row with Selected label + collapse/expand toggle button
    const title = this.add.text(rect.x + 12, rect.y + rect.headerH / 2, `SELECTED: ${meta.shortLabel}`, {
      fontFamily: FONTS.display,
      fontSize: rect.headerH <= 32 ? '11px' : '13px',
      fontStyle: 'bold',
      color: COLORS.amberHex,
      letterSpacing: 1
    }).setOrigin(0, 0.5);
    container.add(title);

    const toggleW = 68;
    const toggleH = Math.max(22, rect.headerH - 8);
    const toggleBtn = createButton(this, {
      x: rect.x + rect.w - toggleW / 2 - 6,
      y: rect.y + rect.headerH / 2,
      width: toggleW,
      height: toggleH,
      label: this.drawerExpanded ? 'HIDE ▲' : 'EDIT ▼',
      variant: 'ghost',
      fontSize: 10,
      radius: 5,
      paddingX: 4,
      onClick: () => {
        this.drawerExpanded = !this.drawerExpanded;
        this._buildInspector(this.scale.width, this.scale.height);
        this._refreshUiBlockRects();
      }
    });
    container.add(toggleBtn);

    if (!this.drawerExpanded) {
      this.inspector = container;
      return;
    }

    // Subtle divider under header
    const divGfx = this.add.graphics();
    divGfx.lineStyle(1, 0x3b4048, 0.7);
    divGfx.beginPath();
    divGfx.moveTo(rect.x + 8, rect.y + rect.headerH);
    divGfx.lineTo(rect.x + rect.w - 8, rect.y + rect.headerH);
    divGfx.strokePath();
    container.add(divGfx);

    const fields = meta.configurableFields;
    const padX = 10;
    const colGap = 12;
    const cellW = Math.floor((rect.w - padX * 2 - colGap * (rect.cols - 1)) / rect.cols);

    fields.forEach((field, idx) => {
      const col = idx % rect.cols;
      const row = Math.floor(idx / rect.cols);
      const sx = rect.x + padX + col * (cellW + colGap);
      const sy = rect.y + rect.headerH + rect.padY + row * rect.rowH;
      const limit = CONTROL_LIMITS[field];
      const fMeta = FIELD_META[field];

      this._createSlider(container, sx, sy, cellW, rect.rowH, field, fMeta.label, fMeta.format, limit, cfg[field]);
    });

    this.inspector = container;
  }

  _createSlider(container, x, y, width, rowH, field, label, formatFn, limit, initialVal) {
    const compact = rowH <= 36;
    const lbl = this.add.text(x + 2, y + (compact ? 2 : 5), label, {
      fontFamily: FONTS.display,
      fontSize: compact ? '10px' : '11px',
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: 0.7
    }).setOrigin(0, 0);

    const valTxt = this.add.text(x + width - 2, y + (compact ? 2 : 5), formatFn(initialVal), {
      fontFamily: FONTS.display,
      fontSize: compact ? '10px' : '11px',
      fontStyle: 'bold',
      color: COLORS.amberHex
    }).setOrigin(1, 0);
    container.add([lbl, valTxt]);

    const trackX = x + 6;
    const trackW = Math.max(40, width - 12);
    const trackY = y + rowH - (compact ? 9 : 13);
    const trackH = compact ? 5 : 6;
    const knobR = compact ? 6 : 7;

    const trackGfx = this.add.graphics();
    const knob = this.add.circle(trackX, trackY, knobR, COLORS.amber, 1);
    knob.setStrokeStyle(1.5, 0xffffff, 0.92);
    container.add([trackGfx, knob]);

    const render = (v) => {
      const ratio = Math.max(0, Math.min(1, (v - limit.min) / (limit.max - limit.min)));
      trackGfx.clear();
      trackGfx.fillStyle(0x252a33, 1);
      trackGfx.fillRoundedRect(trackX, trackY - trackH / 2, trackW, trackH, trackH / 2);
      trackGfx.fillStyle(COLORS.amber, 0.95);
      trackGfx.fillRoundedRect(trackX, trackY - trackH / 2, Math.max(4, trackW * ratio), trackH, trackH / 2);
      knob.x = trackX + trackW * ratio;
      valTxt.setText(formatFn(v));
    };

    render(initialVal);

    const sliderSpec = {
      field,
      trackX,
      trackW,
      min: limit.min,
      max: limit.max,
      step: limit.step,
      render
    };
    this.sliderRefs[field] = sliderSpec;

    const hit = this.add.zone(trackX + trackW / 2, y + rowH / 2 + 2, trackW + 18, Math.max(24, rowH - 2))
      .setInteractive({ useHandCursor: true });
    container.add(hit);

    hit.on('pointerdown', (pointer) => {
      if (this.dragPointerId !== null || this.activeSlider !== null) return;
      this.activeSlider = { pointerId: pointer.id, ...sliderSpec };
      this._applySliderPointer(pointer);
    });
  }

  _applySliderPointer(pointer) {
    if (!this.activeSlider) return;
    const { field, trackX, trackW, min, max, step } = this.activeSlider;
    const ratio = Math.max(0, Math.min(1, (pointer.x - trackX) / trackW));
    const nextVal = roundToStep(min + ratio * (max - min), step, min, max);

    this.workingConfig.controls[this.selectedId][field] = nextVal;
    // Sanitize immediately so constraints (e.g. fireThreshold >= deadZone + 0.12) always hold live
    this.workingConfig = sanitizeMobileControls(this.workingConfig);

    // Sync all visible slider visuals (handles coupled aimStick deadZone/fireThreshold)
    const activeCfg = this.workingConfig.controls[this.selectedId];
    for (const [f, ref] of Object.entries(this.sliderRefs)) {
      if (ref && activeCfg[f] !== undefined) {
        ref.render(activeCfg[f]);
      }
    }

    this._renderControls();
    this._drawGuidesAndSelection();
  }

  _refreshUiBlockRects() {
    this.uiBlockRects = [];
    if (this.topBarRect) this.uiBlockRects.push(this.topBarRect);
    if (this.inspectorRect) this.uiBlockRects.push(this.inspectorRect);
  }

  _isOverUiPanel(px, py) {
    for (const rect of this.uiBlockRects) {
      if (pointInRect(px, py, rect)) return true;
    }
    return false;
  }

  _hitTestControl(px, py) {
    if (!this.resolvedLayout) return null;
    const { controls } = this.resolvedLayout;
    for (const id of HIT_PRIORITY) {
      const c = controls[id];
      if (!c) continue;
      if (id === 'fireIndicator') {
        const hw = Math.max(c.width / 2 + 8, 28);
        const hh = Math.max(c.height / 2 + 8, 20);
        if (Math.abs(px - c.x) <= hw && Math.abs(py - c.y) <= hh) {
          return id;
        }
      } else {
        const dist = Math.hypot(px - c.x, py - c.y);
        if (dist <= Math.max(c.hitRadius, 28)) {
          return id;
        }
      }
    }
    return null;
  }

  _handlePointerDown(pointer) {
    if (this.activeSlider !== null) return;
    if (this.dragPointerId !== null) return;
    if (this._isOverUiPanel(pointer.x, pointer.y)) return;

    const hitId = this._hitTestControl(pointer.x, pointer.y);
    if (!hitId) return;

    const changedSelection = hitId !== this.selectedId;
    this.selectedId = hitId;
    const ctrl = this.resolvedLayout.controls[hitId];
    this.dragPointerId = pointer.id;
    this.dragControlId = hitId;
    this.dragOffsetX = pointer.x - ctrl.x;
    this.dragOffsetY = pointer.y - ctrl.y;
    this.snapLines = { snapX: null, snapY: null };

    playSfx(this, 'button_click');

    if (changedSelection) {
      this._buildInspector(this.scale.width, this.scale.height);
      this._refreshUiBlockRects();
    }
    this._drawGuidesAndSelection();
  }

  _handlePointerMove(pointer) {
    if (this.activeSlider && pointer.id === this.activeSlider.pointerId) {
      this._applySliderPointer(pointer);
      return;
    }

    if (this.dragPointerId === null || pointer.id !== this.dragPointerId || !this.dragControlId) {
      return;
    }

    const w = this.scale.width;
    const h = this.scale.height;
    const id = this.dragControlId;
    const targetX = pointer.x - this.dragOffsetX;
    const targetY = pointer.y - this.dragOffsetY;

    const otherCenters = [];
    for (const otherId of CONTROL_IDS) {
      if (otherId === id) continue;
      const oc = this.resolvedLayout.controls[otherId];
      if (oc) otherCenters.push({ x: oc.x, y: oc.y });
    }

    const snapped = snapControlPosition(targetX, targetY, w, h, otherCenters, 10);
    this.snapLines = { snapX: snapped.snapX, snapY: snapped.snapY };

    const ctrl = this.resolvedLayout.controls[id];
    const extents = id === 'fireIndicator'
      ? { halfW: ctrl.width / 2, halfH: ctrl.height / 2 }
      : ctrl.radius;

    const norm = toNormalizedPosition(snapped.x, snapped.y, w, h, extents, this.safeArea);
    this.workingConfig.controls[id].x = norm.x;
    this.workingConfig.controls[id].y = norm.y;

    this._renderControls();
    this._drawGuidesAndSelection();
  }

  _handlePointerUp(pointer) {
    if (this.activeSlider && pointer.id === this.activeSlider.pointerId) {
      this.activeSlider = null;
      return;
    }

    if (this.dragPointerId !== null && pointer.id === this.dragPointerId) {
      this.dragPointerId = null;
      this.dragControlId = null;
      this.snapLines = { snapX: null, snapY: null };
      // Re-position inspector neatly opposite the newly placed control once drag finishes
      this._buildInspector(this.scale.width, this.scale.height);
      this._refreshUiBlockRects();
      this._drawGuidesAndSelection();
    }
  }

  _returnToCaller() {
    if (this.returnTo === 'PauseScene' && this.scene.isPaused('PauseScene')) {
      this.scene.resume('PauseScene');
      this.scene.stop();
      return;
    }
    this.scene.start(this.returnTo);
  }

  _handleCancel() {
    this._returnToCaller();
  }

  _handleResetSelected() {
    this.workingConfig = resetControlToDefault(this.workingConfig, this.selectedId);
    this._renderControls();
    this._buildInspector(this.scale.width, this.scale.height);
    this._refreshUiBlockRects();
    this._drawGuidesAndSelection();
    const toastY = (this.topBarRect ? this.topBarRect.y + this.topBarRect.h : 52) + 26;
    showToast(this, `${CONTROL_META[this.selectedId].shortLabel} RESET`, COLORS.amberHex, toastY);
  }

  _handleResetAll() {
    this.workingConfig = resetAllMobileControls();
    this._renderControls();
    this._buildInspector(this.scale.width, this.scale.height);
    this._refreshUiBlockRects();
    this._drawGuidesAndSelection();
    const toastY = (this.topBarRect ? this.topBarRect.y + this.topBarRect.h : 52) + 26;
    showToast(this, 'ALL CONTROLS RESET', COLORS.amberHex, toastY);
  }

  _handleSave() {
    const sanitized = sanitizeMobileControls(this.workingConfig);
    saveMobileControls(sanitized);

    if (this.saveManager && typeof this.saveManager.setMobileControls === 'function') {
      try {
        this.saveManager.setMobileControls(sanitized);
      } catch {
        // Ignore optional saveManager hook failure
      }
    }

    // Live-notify GameScene if currently registered/active
    try {
      const gameScene = this.scene.manager?.keys?.GameScene;
      if (gameScene && typeof gameScene.applyMobileControlsConfig === 'function') {
        gameScene.applyMobileControlsConfig(sanitized);
      }
    } catch {
      // GameScene may not be active
    }

    const toastY = (this.topBarRect ? this.topBarRect.y + this.topBarRect.h : 52) + 26;
    showToast(this, 'LAYOUT SAVED', COLORS.greenHex, toastY);

    if (this._exitTimer) this._exitTimer.remove(false);
    this._exitTimer = this.time.delayedCall(260, () => {
      this._exitTimer = null;
      if (!this._destroyed && this.sys?.isActive()) {
        this._returnToCaller();
      }
    });
  }
}
