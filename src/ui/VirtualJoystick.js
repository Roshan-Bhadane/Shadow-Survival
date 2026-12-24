import { COLORS, FONTS } from '../config.js';
import { DEFAULT_STICK_CONFIG, TwinStickController } from '../systems/TwinStickInput.js';
import {
  loadMobileControls,
  resolveControlLayout,
  sanitizeMobileControls
} from '../systems/MobileControlsConfig.js';
import {
  BUTTON_HIT_SLOP,
  readSafeAreaInsets
} from '../utils/mobileLayout.js';
import { hasTexture, isCompactViewport, isTouchDevice } from './MenuUI.js';

/**
 * Reads all four safe-area insets via the shared DOM-probe helper, falling back to 0.
 */
export function getSafeAreaInsets() {
  return readSafeAreaInsets();
}

function roundHalf(val) {
  return Math.round(val * 2) / 2;
}

/**
 * Dark-horror responsive multi-touch Twin Virtual Joysticks:
 *  - Bottom-left: MOVE stick with smooth dead-zone rescaling.
 *  - Bottom-right: AIM / FIRE stick (inner zone = aim only, outer crimson ring = aim + fire).
 *  - Compact action buttons: RLD (reload), SWAP (cycle weapon), SCOPE (1x-4x zoom), and ABILITY (active skill).
 * Automatically stays hidden on desktop mouse viewports (>= 760px wide, non-coarse pointer).
 */
export class VirtualJoystick {
  constructor(scene, opts = {}) {
    this.scene = scene;
    this.forceShow = Boolean(opts.forceShow);
    this.isBlockedPoint = typeof opts.isBlockedPoint === 'function' ? opts.isBlockedPoint : () => false;
    this.safeAreaOverride = opts.safeArea || null;
    this.controlsConfig = opts.controlsConfig
      ? sanitizeMobileControls(opts.controlsConfig)
      : loadMobileControls();
    this.enabled = true;
    this.visible = false;
    this.isAutoMode = false;
    this.autoLocked = false;
    this._destroyed = false;

    this.reloadQueued = false;
    this.switchQueued = false;
    this.scopeQueued = false;
    this.abilityQueued = false;
    this.zoomLevel = 1;
    this.abilityState = {
      shortName: 'SKILL',
      ready: true,
      waveExhausted: false,
      cooldownRatio: 0,
      activeRatio: 0,
      cooldownSec: 0,
      accentColor: 0x74c0fc,
      accentHex: '#74c0fc'
    };
    this._abilityRenderKey = '';
    this._btnPointerIds = new Set();
    this._btnTimers = { reload: null, swap: null, scope: null, ability: null };

    this.vpWidth = scene.scale?.width ?? 1280;
    this.vpHeight = scene.scale?.height ?? 720;

    this.leftMaxRadius = opts.leftMaxRadius ?? DEFAULT_STICK_CONFIG.leftMaxRadius;
    this.rightMaxRadius = opts.rightMaxRadius ?? DEFAULT_STICK_CONFIG.rightMaxRadius;
    this.leftBaseRadius = this.leftMaxRadius + 12;
    this.rightBaseRadius = this.rightMaxRadius + 12;
    this.thumbRadius = 21;
    this.aimThumbRadius = 21;
    this.deadZone = opts.deadZone ?? DEFAULT_STICK_CONFIG.deadZone;
    this.leftDeadZone = this.deadZone;
    this.rightDeadZone = this.deadZone;
    this.leftSensitivity = DEFAULT_STICK_CONFIG.leftSensitivity;
    this.rightSensitivity = DEFAULT_STICK_CONFIG.rightSensitivity;
    this.maxResponse = DEFAULT_STICK_CONFIG.maxResponse;
    this.fireThreshold = opts.fireThreshold ?? DEFAULT_STICK_CONFIG.fireThreshold;

    this.controller = new TwinStickController({
      leftMaxRadius: this.leftMaxRadius,
      rightMaxRadius: this.rightMaxRadius,
      deadZone: this.deadZone,
      leftDeadZone: this.leftDeadZone,
      rightDeadZone: this.rightDeadZone,
      leftSensitivity: this.leftSensitivity,
      rightSensitivity: this.rightSensitivity,
      maxResponse: this.maxResponse,
      fireThreshold: this.fireThreshold,
      width: this.vpWidth,
      height: this.vpHeight,
      enabled: false
    });

    this._leftRenderKey = '';
    this._rightRenderKey = '';

    this.root = scene.add.container(0, 0);
    this.root.setScrollFactor(0);
    this.root.setDepth(210);

    // Left stick (MOVE)
    this.leftContainer = scene.add.container(0, 0);
    this.leftBaseGfx = scene.add.graphics();
    this.leftLabel = scene.add.text(0, 0, 'MOVE', {
      fontFamily: FONTS.display,
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#9aa0a6',
      letterSpacing: 1.5
    }).setOrigin(0.5);
    this.leftThumbGfx = scene.add.graphics();
    this.leftContainer.add([this.leftBaseGfx, this.leftLabel, this.leftThumbGfx]);
    this.root.add(this.leftContainer);

    // Right stick (AIM / FIRE)
    this.rightContainer = scene.add.container(0, 0);
    this.rightBaseGfx = scene.add.graphics();
    this.rightThumbGfx = scene.add.graphics();
    this.rightContainer.add([
      this.rightBaseGfx,
      this.rightThumbGfx
    ]);
    this.root.add(this.rightContainer);

    // Independent Fire Threshold / Status Indicator badge (customizable pos/size/opacity)
    this.badgeContainer = scene.add.container(0, 0);
    this.rightBadgeBg = scene.add.graphics();
    this.rightBadgeTxt = scene.add.text(0, 0, 'AIM / FIRE', {
      fontFamily: FONTS.display,
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#9aa0a6',
      letterSpacing: 1.2
    }).setOrigin(0.5);
    this.badgeContainer.add([this.rightBadgeBg, this.rightBadgeTxt]);
    this.root.add(this.badgeContainer);

    // Action buttons (RLD, SWAP, SCOPE & ABILITY)
    this.reloadBtn = this._makeActionButton('RLD', 'icon_reload', 28, 0x1b2029, COLORS.amber);
    this.swapBtn = this._makeActionButton('SWAP', 'icon_restart', 28, 0x1b2029, COLORS.cyan);
    this.scopeBtn = this._makeScopeButton(28);
    this.abilityBtn = this._makeAbilityButton(28);
    this.root.add([this.reloadBtn.container, this.swapBtn.container, this.scopeBtn.container, this.abilityBtn.container]);

    this._bindEvents();
    this.resize(this.vpWidth, this.vpHeight);
  }

  _makeActionButton(label, iconKey, radius, fillColor, borderColor) {
    const container = this.scene.add.container(0, 0);
    const gfx = this.scene.add.graphics();
    container.add(gfx);

    let iconObj = null;
    if (hasTexture(this.scene, iconKey)) {
      iconObj = this.scene.add.image(0, -6, iconKey);
      const scale = (radius * 0.72) / Math.max(iconObj.width, iconObj.height, 1);
      iconObj.setScale(scale);
      iconObj.setTint(COLORS.bone);
      container.add(iconObj);
    }

    const txt = this.scene.add.text(0, iconObj ? radius * 0.42 : 0, label, {
      fontFamily: FONTS.display,
      fontSize: '10px',
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: 0.9
    }).setOrigin(0.5);
    container.add(txt);

    const draw = (pressed = false) => {
      const r = btn.radius;
      gfx.clear();
      gfx.fillStyle(0x000000, 0.42);
      gfx.fillCircle(0, 2, r + 2);
      gfx.fillStyle(pressed ? borderColor : fillColor, pressed ? 0.88 : 0.78);
      gfx.fillCircle(0, 0, r);
      gfx.lineStyle(pressed ? 2.5 : 1.8, pressed ? 0xffffff : borderColor, pressed ? 0.95 : 0.85);
      gfx.strokeCircle(0, 0, r);
    };

    const btn = { container, gfx, iconObj, txt, radius, draw, pos: { x: 0, y: 0 } };
    draw(false);
    return btn;
  }

  _makeScopeButton(radius = 28) {
    const container = this.scene.add.container(0, 0);
    const gfx = this.scene.add.graphics();
    container.add(gfx);

    const txt = this.scene.add.text(0, Math.round(radius * 0.44), `${this.zoomLevel || 1}x`, {
      fontFamily: FONTS.display,
      fontSize: '11px',
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: 0.6
    }).setOrigin(0.5);
    container.add(txt);

    const draw = (pressed = false) => {
      const r = btn.radius;
      const lvl = this.zoomLevel || 1;
      const isZoomed = lvl > 1;
      const activeBorder = isZoomed ? COLORS.amber : COLORS.cyan;
      const activeFill = isZoomed ? 0x2f2108 : 0x16202b;
      const reticleColor = isZoomed ? COLORS.gold : COLORS.bone;

      gfx.clear();

      // Active glow halo when zoomed out
      if (isZoomed) {
        gfx.fillStyle(COLORS.amber, pressed ? 0.34 : 0.22);
        gfx.fillCircle(0, 0, r + 5);
      }

      gfx.fillStyle(0x000000, 0.44);
      gfx.fillCircle(0, 2, r + 2);
      gfx.fillStyle(pressed ? activeBorder : activeFill, pressed ? 0.9 : isZoomed ? 0.88 : 0.78);
      gfx.fillCircle(0, 0, r);
      gfx.lineStyle(
        pressed ? 2.6 : isZoomed ? 2.3 : 1.8,
        pressed ? 0xffffff : activeBorder,
        pressed ? 0.96 : isZoomed ? 0.95 : 0.82
      );
      gfx.strokeCircle(0, 0, r);

      // Extra inner highlight ring when zoomed out so state reads clearly even at low opacity
      if (isZoomed) {
        gfx.lineStyle(1.1, COLORS.gold, pressed ? 0.85 : 0.58);
        gfx.strokeCircle(0, 0, Math.max(4, r - 3.5));
      }

      // Drawn tactical scope / reticle icon
      const icY = -Math.round(r * 0.2);
      const lensR = Math.max(5.5, r * 0.27);
      const tickIn = lensR - 1.5;
      const tickOut = lensR + Math.max(2.5, r * 0.12);

      gfx.lineStyle(1.6, pressed ? 0xffffff : reticleColor, pressed ? 1 : isZoomed ? 0.96 : 0.86);
      gfx.strokeCircle(0, icY, lensR);
      gfx.beginPath();
      gfx.moveTo(0, icY - tickOut); gfx.lineTo(0, icY - tickIn);
      gfx.moveTo(0, icY + tickIn); gfx.lineTo(0, icY + tickOut);
      gfx.moveTo(-tickOut, icY); gfx.lineTo(-tickIn, icY);
      gfx.moveTo(tickIn, icY); gfx.lineTo(tickOut, icY);
      gfx.strokePath();

      gfx.fillStyle(pressed ? 0xffffff : isZoomed ? COLORS.amber : COLORS.cyan, 0.95);
      gfx.fillCircle(0, icY, Math.max(1.4, r * 0.065));

      txt.setText(`${lvl}x`);
      txt.setY(Math.round(r * 0.44));
      txt.setFontSize(`${Math.max(9, Math.round(r * 0.38))}px`);
      txt.setColor(pressed ? '#ffffff' : isZoomed ? COLORS.goldHex : COLORS.boneHex);
    };

    const btn = { container, gfx, iconObj: null, txt, radius, draw, pos: { x: 0, y: 0 } };
    draw(false);
    return btn;
  }

  _makeAbilityButton(radius = 28) {
    const container = this.scene.add.container(0, 0);
    const gfx = this.scene.add.graphics();
    container.add(gfx);

    const txt = this.scene.add.text(0, Math.round(radius * 0.08), 'SKILL', {
      fontFamily: FONTS.display,
      fontSize: '10px',
      fontStyle: 'bold',
      color: COLORS.cyanHex,
      letterSpacing: 0.7
    }).setOrigin(0.5);
    container.add(txt);

    const draw = (pressed = false) => {
      const r = btn.radius;
      const st = this.abilityState || {};
      const accent = Number.isFinite(st.accentColor) ? st.accentColor : COLORS.cyan;
      const accentHex = typeof st.accentHex === 'string' && st.accentHex ? st.accentHex : COLORS.cyanHex;
      const activeRatio = Math.max(0, Math.min(1, Number(st.activeRatio) || 0));
      const cooldownRatio = Math.max(0, Math.min(1, Number(st.cooldownRatio) || 0));
      const cooldownSec = Math.max(0, Number(st.cooldownSec) || 0);
      const isActive = activeRatio > 0;
      const isCooling = !isActive && (st.ready === false || cooldownRatio > 0 || cooldownSec > 0);
      const isReady = !isActive && !isCooling;

      gfx.clear();

      // Subtle glow halo when active or ready
      if (isActive) {
        gfx.fillStyle(accent, pressed ? 0.42 : 0.28);
        gfx.fillCircle(0, 0, r + 6);
      } else if (isReady) {
        gfx.fillStyle(accent, pressed ? 0.36 : 0.16);
        gfx.fillCircle(0, 0, r + 4);
      }

      // Drop shadow
      gfx.fillStyle(0x000000, 0.46);
      gfx.fillCircle(0, 2, r + 2);

      // Base circular body
      const fillColor = pressed ? accent : isActive ? 0x0c1b29 : isReady ? 0x101824 : 0x0d1015;
      const fillAlpha = pressed ? 0.92 : isActive ? 0.9 : isReady ? 0.86 : 0.8;
      gfx.fillStyle(fillColor, fillAlpha);
      gfx.fillCircle(0, 0, r);

      // Radial cooldown overlay / progress arc
      const startAngle = -Math.PI / 2;
      if (isCooling) {
        if (cooldownRatio > 0.01) {
          // Subtle dim sector showing remaining cooldown
          const remEnd = startAngle + Math.PI * 2 * cooldownRatio;
          gfx.fillStyle(0x000000, 0.44);
          gfx.beginPath();
          gfx.moveTo(0, 0);
          gfx.arc(0, 0, Math.max(2, r - 2), startAngle, remEnd, false);
          gfx.closePath();
          gfx.fillPath();

          // Elapsed recharge arc on outer edge
          const progress = Math.max(0, 1 - cooldownRatio);
          if (progress > 0.01) {
            gfx.lineStyle(2.6, accent, 0.82);
            gfx.beginPath();
            gfx.arc(0, 0, Math.max(4, r - 2), startAngle, startAngle + Math.PI * 2 * progress, false);
            gfx.strokePath();
          }
        }
        gfx.lineStyle(1.6, 0x495057, 0.72);
        gfx.strokeCircle(0, 0, r);
      } else if (isActive) {
        // Active bright rim + duration sweep arc
        gfx.lineStyle(pressed ? 2.8 : 2.4, pressed ? 0xffffff : accent, 0.98);
        gfx.strokeCircle(0, 0, r);
        gfx.lineStyle(2.6, COLORS.gold, 0.95);
        gfx.beginPath();
        gfx.arc(0, 0, Math.max(4, r - 3.5), startAngle, startAngle + Math.PI * 2 * activeRatio, false);
        gfx.strokePath();
      } else {
        // Ready vibrant accent rim + crisp inner ring
        gfx.lineStyle(pressed ? 2.6 : 2.1, pressed ? 0xffffff : accent, pressed ? 0.98 : 0.94);
        gfx.strokeCircle(0, 0, r);
        gfx.lineStyle(1.1, pressed ? 0xffffff : accent, pressed ? 0.72 : 0.4);
        gfx.strokeCircle(0, 0, Math.max(4, r - 3.5));
      }

      // Small tactical diamond pip above text when ready or active
      if (isReady || isActive) {
        const py = -Math.round(r * 0.48);
        const pr = Math.max(2.2, r * 0.1);
        gfx.fillStyle(pressed ? 0xffffff : isActive ? COLORS.gold : accent, 0.96);
        gfx.beginPath();
        gfx.moveTo(0, py - pr);
        gfx.lineTo(pr, py);
        gfx.lineTo(0, py + pr);
        gfx.lineTo(-pr, py);
        gfx.closePath();
        gfx.fillPath();
      }

      // Centered label (cooldown seconds, wave-used, or short ability name)
      if (isCooling && cooldownSec > 0) {
        const secStr = `${Math.ceil(cooldownSec)}s`;
        txt.setText(secStr);
        txt.setY(0);
        txt.setFontSize(`${Math.max(11, Math.round(r * 0.44))}px`);
        txt.setColor('#ced4da');
      } else if (isCooling && st.waveExhausted) {
        txt.setText('USED');
        txt.setY(0);
        txt.setFontSize(`${Math.max(9, Math.round(r * 0.30))}px`);
        txt.setColor('#9aa0a6');
      } else {
        const label = String(st.shortName || 'SKILL').toUpperCase().slice(0, 6);
        const sizeRatio = label.length >= 6 ? 0.27 : label.length >= 5 ? 0.31 : 0.35;
        txt.setText(label);
        txt.setY(Math.round(r * 0.08));
        txt.setFontSize(`${Math.max(8, Math.round(r * sizeRatio))}px`);
        txt.setColor(pressed || isActive ? '#ffffff' : isReady ? accentHex : '#9aa0a6');
      }
    };

    const btn = { container, gfx, iconObj: null, txt, radius, draw, pos: { x: 0, y: 0 } };
    draw(false);
    return btn;
  }

  _updateButtonVisual(btn, radius) {
    btn.radius = radius;
    if (btn.iconObj) {
      const scale = (radius * 0.72) / Math.max(btn.iconObj.width, btn.iconObj.height, 1);
      btn.iconObj.setScale(scale);
      btn.iconObj.setY(-Math.round(radius * 0.22));
      btn.txt.setY(Math.round(radius * 0.42));
    }
    btn.draw(false);
  }

  _drawLeftStick(force = false) {
    const left = this.controller.getLeftState();
    const tx = roundHalf(left.thumbX);
    const ty = roundHalf(left.thumbY);
    const key = `${tx}|${ty}|${left.active ? 1 : 0}|${this.leftBaseRadius}|${this.leftDeadZone}|${this.thumbRadius}`;
    if (!force && key === this._leftRenderKey) return;
    this._leftRenderKey = key;

    const baseR = this.leftBaseRadius;
    const dzR = this.leftMaxRadius * this.leftDeadZone;
    const thumbR = this.thumbRadius;
    const active = left.active;

    const bg = this.leftBaseGfx;
    bg.clear();

    // Outer shadow halo
    bg.fillStyle(0x000000, active ? 0.34 : 0.24);
    bg.fillCircle(0, 2, baseR + 4);

    // Charcoal circular base
    bg.fillStyle(0x0c0e14, active ? 0.62 : 0.46);
    bg.fillCircle(0, 0, baseR);

    // Outer ring (steel idle -> amber active)
    bg.lineStyle(active ? 2.4 : 1.8, active ? COLORS.amber : COLORS.steel, active ? 0.92 : 0.56);
    bg.strokeCircle(0, 0, baseR);

    // Faint inner travel guide
    bg.lineStyle(1, 0xffffff, active ? 0.14 : 0.08);
    bg.strokeCircle(0, 0, this.leftMaxRadius * 0.62);

    // Dead-zone inner ring
    bg.lineStyle(1, active ? COLORS.amber : COLORS.steel, active ? 0.32 : 0.2);
    bg.strokeCircle(0, 0, Math.max(4, dzR));

    // Subtle cardinal ticks
    bg.lineStyle(1.4, active ? COLORS.amber : COLORS.steel, active ? 0.45 : 0.26);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const r0 = baseR - 7;
      const r1 = baseR - 2;
      bg.beginPath();
      bg.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      bg.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      bg.strokePath();
    }

    // Idle MOVE label positioning/opacity
    this.leftLabel.setPosition(0, Math.round(baseR * 0.56));
    this.leftLabel.setAlpha(active ? 0.18 : 0.62);
    this.leftLabel.setColor(active ? COLORS.amberHex : '#9aa0a6');

    // Thumb knob
    const tg = this.leftThumbGfx;
    tg.clear();
    tg.fillStyle(0x000000, 0.36);
    tg.fillCircle(tx, ty + 2, thumbR + 1);
    tg.fillStyle(active ? COLORS.amber : 0xadb5bd, active ? 0.88 : 0.52);
    tg.fillCircle(tx, ty, thumbR);
    tg.lineStyle(2, active ? 0xfff4e0 : 0xffffff, active ? 0.92 : 0.48);
    tg.strokeCircle(tx, ty, thumbR);
    tg.fillStyle(0xffffff, active ? 0.22 : 0.1);
    tg.fillCircle(tx - thumbR * 0.22, ty - thumbR * 0.22, thumbR * 0.32);
  }

  _drawRightStick(force = false) {
    const aim = this.controller.getAimState();
    const tx = roundHalf(aim.thumbX);
    const ty = roundHalf(aim.thumbY);
    const angleKey = aim.hasAim ? Math.round(aim.angle * 30) : 0;
    const autoFlag = this.isAutoMode ? 1 : 0;
    const lockFlag = this.autoLocked ? 1 : 0;
    const key = `${tx}|${ty}|${aim.active ? 1 : 0}|${aim.hasAim ? 1 : 0}|${aim.zone}|${angleKey}|${autoFlag}|${lockFlag}|${this.rightBaseRadius}|${this.rightDeadZone}|${this.fireThreshold}|${this.aimThumbRadius}`;
    if (!force && key === this._rightRenderKey) return;
    this._rightRenderKey = key;

    const baseR = this.rightBaseRadius;
    const dzR = this.rightMaxRadius * this.rightDeadZone;
    const fireR = this.rightMaxRadius * this.fireThreshold;
    const thumbR = this.aimThumbRadius || this.thumbRadius;
    const active = aim.active;
    const isAuto = this.isAutoMode;
    const isAutoFiring = isAuto && aim.hasAim && this.autoLocked;
    const isAutoAiming = isAuto && aim.hasAim && !this.autoLocked;
    const isAim = !isAuto && aim.zone === 'aim';
    const isFire = !isAuto && aim.zone === 'fire';

    const bg = this.rightBaseGfx;
    bg.clear();

    // Outer glow halo when firing (emerald in AUTO lock, crimson in MANUAL outer zone)
    if (isAutoFiring) {
      bg.fillStyle(COLORS.green, 0.16);
      bg.fillCircle(0, 0, baseR + 11);
      bg.fillStyle(COLORS.green, 0.22);
      bg.fillCircle(0, 0, baseR + 5);
    } else if (isFire) {
      bg.fillStyle(0xff4d4d, 0.16);
      bg.fillCircle(0, 0, baseR + 12);
      bg.fillStyle(0xff4d4d, 0.2);
      bg.fillCircle(0, 0, baseR + 6);
    } else {
      bg.fillStyle(0x000000, active ? 0.34 : 0.24);
      bg.fillCircle(0, 2, baseR + 4);
    }

    // Charcoal circular base
    bg.fillStyle(0x0c0e14, isFire || isAutoFiring ? 0.72 : active ? 0.62 : 0.46);
    bg.fillCircle(0, 0, baseR);

    // Subtle tinted wash reflecting mode & active state
    if (isAutoFiring) {
      bg.fillStyle(0x1b4728, 0.28);
      bg.fillCircle(0, 0, baseR);
    } else if (isAutoAiming) {
      bg.fillStyle(COLORS.cyan, 0.08);
      bg.fillCircle(0, 0, baseR);
    } else if (isFire) {
      bg.fillStyle(0x7a1616, 0.22);
      bg.fillCircle(0, 0, baseR);
    } else if (isAim) {
      bg.fillStyle(COLORS.amber, 0.08);
      bg.fillCircle(0, 0, fireR);
    }

    // Outer boundary ring
    const outerColor = isAutoFiring
      ? COLORS.green
      : isAutoAiming
        ? COLORS.cyan
        : isAuto
          ? 0x4b8f68
          : isFire
            ? 0xff4d4d
            : isAim
              ? COLORS.amber
              : COLORS.steel;
    bg.lineStyle(isFire || isAutoFiring ? 2.8 : active ? 2.2 : 1.8, outerColor, isFire || isAutoFiring ? 0.96 : active ? 0.88 : 0.62);
    bg.strokeCircle(0, 0, baseR);

    if (isAuto) {
      // Soft inner alignment guide (no outer-ring fire gate in AUTO mode)
      bg.lineStyle(1.1, isAutoFiring ? COLORS.green : COLORS.cyan, isAutoFiring ? 0.55 : 0.28);
      bg.strokeCircle(0, 0, (dzR + baseR) * 0.52);
    } else {
      // Prominent firing-threshold ring (0.62 * rightMaxRadius) in MANUAL mode
      const fireRingColor = isFire ? 0xff4d4d : isAim ? 0xff8787 : 0xc92a2a;
      bg.lineStyle(isFire ? 2.8 : isAim ? 2 : 1.6, fireRingColor, isFire ? 0.98 : isAim ? 0.66 : 0.42);
      bg.strokeCircle(0, 0, fireR);

      // Faint inner AIM guide ring
      const aimGuideR = (dzR + fireR) * 0.5;
      bg.lineStyle(1, isAim ? COLORS.amber : COLORS.steel, isAim ? 0.42 : 0.16);
      bg.strokeCircle(0, 0, aimGuideR);
    }

    // Dead-zone center dot
    bg.fillStyle(active ? outerColor : COLORS.steel, active ? 0.34 : 0.24);
    bg.fillCircle(0, 0, Math.max(4, dzR));

    // Directional aim tick on outer rim when aiming/firing
    if (aim.hasAim) {
      const a = aim.angle;
      const tipX = Math.cos(a) * (baseR + 4);
      const tipY = Math.sin(a) * (baseR + 4);
      const perpX = -Math.sin(a) * 5;
      const perpY = Math.cos(a) * 5;
      const baseX = Math.cos(a) * (baseR - 5);
      const baseY = Math.sin(a) * (baseR - 5);
      const tickColor = isAutoFiring ? COLORS.green : isAutoAiming ? COLORS.cyan : isFire ? 0xff4d4d : COLORS.amber;
      bg.fillStyle(tickColor, 0.96);
      bg.beginPath();
      bg.moveTo(tipX, tipY);
      bg.lineTo(baseX + perpX, baseY + perpY);
      bg.lineTo(baseX - perpX, baseY - perpY);
      bg.closePath();
      bg.fillPath();
    }

    // Thumb knob color shift reflecting current firing mode & state
    const knobFill = isAutoFiring
      ? COLORS.green
      : isAutoAiming
        ? COLORS.cyan
        : isFire
          ? 0xff4d4d
          : isAim
            ? COLORS.amber
            : 0xadb5bd;
    const knobRim = isAutoFiring
      ? 0xe6fcef
      : isAutoAiming
        ? 0xe2e8f0
        : isFire
          ? 0xffe3e3
          : isAim
            ? 0xfff4e0
            : 0xffffff;
    const knobAlpha = isFire || isAutoFiring ? 0.95 : isAim || isAutoAiming ? 0.9 : active ? 0.72 : 0.56;

    const tg = this.rightThumbGfx;
    tg.clear();
    if (isFire || isAutoFiring) {
      tg.fillStyle(isAutoFiring ? COLORS.green : 0xff4d4d, 0.28);
      tg.fillCircle(tx, ty, thumbR + 6);
    }
    tg.fillStyle(0x000000, 0.38);
    tg.fillCircle(tx, ty + 2, thumbR + 1);
    tg.fillStyle(knobFill, knobAlpha);
    tg.fillCircle(tx, ty, thumbR);
    tg.lineStyle(2, knobRim, active ? 0.95 : 0.52);
    tg.strokeCircle(tx, ty, thumbR);
    tg.fillStyle(0xffffff, isFire || isAutoFiring ? 0.28 : active ? 0.2 : 0.12);
    tg.fillCircle(tx - thumbR * 0.22, ty - thumbR * 0.22, thumbR * 0.32);

    // Compact high-contrast status badge reflecting active mobile mode & lock/fire state
    const label = isAuto
      ? (isAutoFiring ? 'AUTO FIRE' : isAutoAiming ? 'AUTO AIM' : 'AUTO')
      : (isFire ? 'FIRE' : isAim ? 'AIM' : 'AIM / FIRE');
    const textColor = isAuto
      ? (isAutoFiring ? '#e6fcef' : isAutoAiming ? '#e2e8f0' : '#a9e3b8')
      : (isFire ? '#ffe3e3' : isAim ? '#fff4e0' : '#e2e8f0');
    const pillBorder = isAuto
      ? (isAutoFiring ? COLORS.green : isAutoAiming ? COLORS.cyan : 0x4b8f68)
      : (isFire ? 0xff4d4d : isAim ? COLORS.amber : COLORS.steel);
    const pillFill = isAuto
      ? (isAutoFiring ? 0x10301c : isAutoAiming ? 0x0e2230 : 0x0c1612)
      : (isFire ? 0x5c1010 : isAim ? 0x3b2606 : 0x0c0e14);
    const pillW = isAuto
      ? (isAutoFiring || isAutoAiming ? 72 : 52)
      : (isFire || isAim ? 48 : 74);
    const pillH = 19;

    this.rightBadgeTxt.setText(label);
    this.rightBadgeTxt.setColor(textColor);
    this.rightBadgeTxt.setPosition(0, 0);
    this.rightBadgeTxt.setAlpha(active ? 1 : 0.92);

    const bb = this.rightBadgeBg;
    bb.clear();
    bb.fillStyle(pillFill, active ? 0.95 : 0.82);
    bb.fillRoundedRect(-pillW / 2, -pillH / 2, pillW, pillH, 9.5);
    bb.lineStyle(isFire || isAutoFiring ? 1.6 : 1.1, pillBorder, active ? 0.96 : 0.68);
    bb.strokeRoundedRect(-pillW / 2, -pillH / 2, pillW, pillH, 9.5);
  }

  _flashActionButton(key, btn) {
    if (this._btnTimers[key]) {
      this._btnTimers[key].remove(false);
      this._btnTimers[key] = null;
    }
    btn.draw(true);
    btn.container.setScale(0.92);
    if (this.scene?.time?.delayedCall) {
      this._btnTimers[key] = this.scene.time.delayedCall(120, () => {
        this._btnTimers[key] = null;
        if (this._destroyed || !btn?.draw || !btn?.container?.scene) return;
        btn.draw(false);
        btn.container.setScale(1);
      });
    }
  }

  _clearTimers() {
    for (const key of ['reload', 'swap', 'scope', 'ability']) {
      if (this._btnTimers[key]) {
        this._btnTimers[key].remove(false);
        this._btnTimers[key] = null;
      }
    }
  }

  _hitBtn(btn, px, py, slop = BUTTON_HIT_SLOP) {
    const d = Math.hypot(px - btn.pos.x, py - btn.pos.y);
    return d <= btn.radius + slop;
  }

  _bindEvents() {
    this._onPointerDown = (pointer) => {
      if (!this.visible || !this.enabled || this._destroyed) return;
      const px = pointer.x;
      const py = pointer.y;

      // Never intercept HUD controls (Pause, Mute, Mode, Weapon card)
      if (this.isBlockedPoint(px, py)) return;

      // Check action buttons first (with generous touch slop)
      if (this._hitBtn(this.reloadBtn, px, py, BUTTON_HIT_SLOP)) {
        this._btnPointerIds.add(pointer.id);
        this.reloadQueued = true;
        this._flashActionButton('reload', this.reloadBtn);
        return;
      }
      if (this._hitBtn(this.swapBtn, px, py, BUTTON_HIT_SLOP)) {
        this._btnPointerIds.add(pointer.id);
        this.switchQueued = true;
        this._flashActionButton('swap', this.swapBtn);
        return;
      }
      if (this._hitBtn(this.scopeBtn, px, py, BUTTON_HIT_SLOP)) {
        this._btnPointerIds.add(pointer.id);
        this.scopeQueued = true;
        this._flashActionButton('scope', this.scopeBtn);
        return;
      }
      if (this._hitBtn(this.abilityBtn, px, py, BUTTON_HIT_SLOP)) {
        this._btnPointerIds.add(pointer.id);
        if (this.abilityState.ready !== false) {
          this.abilityQueued = true;
          this._flashActionButton('ability', this.abilityBtn);
        }
        return;
      }

      const assigned = this.controller.onPointerDown(pointer.id, px, py, false);
      if (assigned === 'left') {
        this._drawLeftStick();
      } else if (assigned === 'right') {
        this._drawRightStick();
      }
    };

    this._onPointerMove = (pointer) => {
      if (!this.visible || !this.enabled || this._destroyed) return;
      const updated = this.controller.onPointerMove(pointer.id, pointer.x, pointer.y);
      if (updated === 'left') {
        this._drawLeftStick();
      } else if (updated === 'right') {
        this._drawRightStick();
      }
    };

    this._onPointerUp = (pointer) => {
      this._btnPointerIds.delete(pointer.id);
      const released = this.controller.onPointerUp(pointer.id);
      if (released === 'left') {
        this._drawLeftStick();
      } else if (released === 'right') {
        this._drawRightStick();
      }
    };

    this._onPointerCancel = (pointer) => {
      this._btnPointerIds.delete(pointer.id);
      const released = this.controller.onPointerCancel(pointer.id);
      if (released === 'left') {
        this._drawLeftStick();
      } else if (released === 'right') {
        this._drawRightStick();
      }
    };

    this._onInterrupt = () => {
      this.resetAll();
    };

    this._onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        this.resetAll();
      }
    };

    if (this.scene?.input) {
      this.scene.input.on('pointerdown', this._onPointerDown);
      this.scene.input.on('pointermove', this._onPointerMove);
      this.scene.input.on('pointerup', this._onPointerUp);
      this.scene.input.on('pointerupoutside', this._onPointerUp);
      this.scene.input.on('pointercancel', this._onPointerCancel);
      this.scene.input.on('gameout', this._onInterrupt);
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('blur', this._onInterrupt);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this._onVisibilityChange);
    }
  }

  setFireButtonMode(isAuto) {
    const next = Boolean(isAuto);
    const changed = next !== this.isAutoMode;
    this.isAutoMode = next;
    if (changed) {
      this.autoLocked = false;
      if (!this._destroyed && this.rightBaseGfx?.scene) {
        this._drawRightStick(true);
      }
    }
  }

  setAutoLocked(locked) {
    const next = Boolean(locked);
    if (next === this.autoLocked) return;
    this.autoLocked = next;
    if (!this._destroyed && this.rightBaseGfx?.scene && this.isAutoMode) {
      this._drawRightStick();
    }
  }

  setVisible(val) {
    this.visible = Boolean(val);
    this.root.setVisible(this.visible);
    this.controller.setEnabled(this.visible && this.enabled);
    if (!this.visible) {
      this.resetAll();
    }
  }

  isShown() {
    return this.visible;
  }

  resetAll() {
    this._clearTimers();
    this._btnPointerIds.clear();
    this.reloadQueued = false;
    this.switchQueued = false;
    this.scopeQueued = false;
    this.abilityQueued = false;
    this.autoLocked = false;
    this.controller.resetAll();
    if (!this._destroyed) {
      for (const btn of [this.reloadBtn, this.swapBtn, this.scopeBtn, this.abilityBtn]) {
        if (btn?.draw && btn?.container?.scene) {
          btn.draw(false);
          btn.container.setScale(1);
        }
      }
      if (this.leftBaseGfx?.scene && this.rightBaseGfx?.scene) {
        this._drawLeftStick();
        this._drawRightStick();
      }
    }
  }

  applyControlsConfig(cfg = null) {
    this.controlsConfig = cfg ? sanitizeMobileControls(cfg) : loadMobileControls();
    this.resize(this.vpWidth, this.vpHeight);
  }

  resize(layoutOrWidth, maybeHeight) {
    let width = this.scene.scale?.width ?? this.vpWidth;
    let height = this.scene.scale?.height ?? this.vpHeight;
    let safeArea = this.safeAreaOverride;

    if (typeof layoutOrWidth === 'object' && layoutOrWidth !== null) {
      width = layoutOrWidth.width ?? width;
      height = layoutOrWidth.height ?? height;
      if (layoutOrWidth.safeArea) {
        safeArea = layoutOrWidth.safeArea;
      }
    } else if (typeof layoutOrWidth === 'number') {
      width = layoutOrWidth;
      height = typeof maybeHeight === 'number' ? maybeHeight : height;
    }

    this.vpWidth = width;
    this.vpHeight = height;

    const insets = safeArea || getSafeAreaInsets();
    const layout = resolveControlLayout(width, height, insets, this.controlsConfig);
    const { controls, moveParams, aimParams } = layout;

    // Show on touch devices, forced mode, or genuine phone-sized viewports.
    // Keep completely hidden on desktop mouse viewports (including narrow desktop windows).
    const isNarrowViewport = isCompactViewport(width, height);
    const shouldShow = this.forceShow || isTouchDevice(this.scene) || isNarrowViewport;

    this.leftMaxRadius = layout.leftMaxRadius;
    this.rightMaxRadius = layout.rightMaxRadius;
    this.leftBaseRadius = layout.leftBaseRadius;
    this.rightBaseRadius = layout.rightBaseRadius;
    this.thumbRadius = layout.thumbRadius;
    this.aimThumbRadius = layout.aimThumbRadius || layout.thumbRadius;
    this.leftDeadZone = moveParams.deadZone;
    this.rightDeadZone = aimParams.deadZone;
    this.leftSensitivity = moveParams.sensitivity;
    this.rightSensitivity = aimParams.sensitivity;
    this.maxResponse = moveParams.maxResponse;
    this.fireThreshold = aimParams.fireThreshold;

    this.controller.setLayout({
      width,
      height,
      leftOrigin: layout.leftOrigin,
      rightOrigin: layout.rightOrigin,
      leftMaxRadius: this.leftMaxRadius,
      rightMaxRadius: this.rightMaxRadius,
      deadZone: this.leftDeadZone,
      leftDeadZone: this.leftDeadZone,
      rightDeadZone: this.rightDeadZone,
      leftSensitivity: this.leftSensitivity,
      rightSensitivity: this.rightSensitivity,
      maxResponse: this.maxResponse,
      fireThreshold: this.fireThreshold
    });

    this.leftContainer.setPosition(controls.moveStick.x, controls.moveStick.y);
    this.leftContainer.setAlpha(controls.moveStick.opacity);

    this.rightContainer.setPosition(controls.aimStick.x, controls.aimStick.y);
    this.rightContainer.setAlpha(controls.aimStick.opacity);

    this.badgeContainer.setPosition(controls.fireIndicator.x, controls.fireIndicator.y);
    this.badgeContainer.setScale(controls.fireIndicator.size);
    this.badgeContainer.setAlpha(controls.fireIndicator.opacity);

    // Shared / customized RLD, SWAP, SCOPE & ABILITY geometry (opacity affects visuals only, never hit area)
    this._updateButtonVisual(this.reloadBtn, controls.reloadBtn.radius);
    this._updateButtonVisual(this.swapBtn, controls.swapBtn.radius);
    this._updateButtonVisual(this.scopeBtn, controls.scopeBtn.radius);
    this._updateButtonVisual(this.abilityBtn, controls.abilityBtn.radius);

    this.reloadBtn.pos = { x: controls.reloadBtn.x, y: controls.reloadBtn.y };
    this.reloadBtn.container.setPosition(controls.reloadBtn.x, controls.reloadBtn.y);
    this.reloadBtn.container.setAlpha(controls.reloadBtn.opacity);

    this.swapBtn.pos = { x: controls.swapBtn.x, y: controls.swapBtn.y };
    this.swapBtn.container.setPosition(controls.swapBtn.x, controls.swapBtn.y);
    this.swapBtn.container.setAlpha(controls.swapBtn.opacity);

    this.scopeBtn.pos = { x: controls.scopeBtn.x, y: controls.scopeBtn.y };
    this.scopeBtn.container.setPosition(controls.scopeBtn.x, controls.scopeBtn.y);
    this.scopeBtn.container.setAlpha(controls.scopeBtn.opacity);

    this.abilityBtn.pos = { x: controls.abilityBtn.x, y: controls.abilityBtn.y };
    this.abilityBtn.container.setPosition(controls.abilityBtn.x, controls.abilityBtn.y);
    this.abilityBtn.container.setAlpha(controls.abilityBtn.opacity);

    this.setVisible(shouldShow);
    this._drawLeftStick(true);
    this._drawRightStick(true);
  }

  isPointOverControls(x, y) {
    if (!this.visible || !Number.isFinite(x) || !Number.isFinite(y)) return false;

    if (this._hitBtn(this.reloadBtn, x, y, BUTTON_HIT_SLOP)) return true;
    if (this._hitBtn(this.swapBtn, x, y, BUTTON_HIT_SLOP)) return true;
    if (this._hitBtn(this.scopeBtn, x, y, BUTTON_HIT_SLOP)) return true;
    if (this._hitBtn(this.abilityBtn, x, y, BUTTON_HIT_SLOP)) return true;

    const dl = Math.hypot(x - this.controller.leftOrigin.x, y - this.controller.leftOrigin.y);
    if (dl <= this.leftBaseRadius + 18) return true;

    const dr = Math.hypot(x - this.controller.rightOrigin.x, y - this.controller.rightOrigin.y);
    if (dr <= this.rightBaseRadius + 22) return true;

    return false;
  }

  getMoveVector() {
    return this.controller.getMoveVector();
  }

  getAimState() {
    return this.controller.getAimState();
  }

  isFirePressed() {
    return Boolean(this.controller.getAimState().firing);
  }

  isAimActive() {
    return Boolean(this.controller.getAimState().hasAim);
  }

  isConsumingPointer(id) {
    return this.controller.isConsumingPointer(id) || this._btnPointerIds.has(id);
  }

  consumeReload() {
    if (this.reloadQueued) {
      this.reloadQueued = false;
      return true;
    }
    return false;
  }

  consumeSwitchWeapon() {
    if (this.switchQueued) {
      this.switchQueued = false;
      return true;
    }
    return false;
  }

  setZoomLevel(level) {
    const parsed = Math.round(Number(level));
    const next = Number.isFinite(parsed) ? Math.max(1, Math.min(4, parsed)) : 1;
    if (next === this.zoomLevel) return;
    this.zoomLevel = next;
    if (!this._destroyed && this.scopeBtn?.draw && this.scopeBtn?.container?.scene) {
      this.scopeBtn.draw(false);
    }
  }

  consumeScopeToggle() {
    if (this.scopeQueued) {
      this.scopeQueued = false;
      return true;
    }
    return false;
  }

  setAbilityState(state = {}) {
    if (!state || typeof state !== 'object') return;
    const prev = this.abilityState;
    const rawName = state.shortName !== undefined ? state.shortName : prev.shortName;
    const shortName = typeof rawName === 'string' && rawName.trim()
      ? rawName.trim().toUpperCase().slice(0, 8)
      : 'SKILL';
    const ready = state.ready !== undefined ? Boolean(state.ready) : prev.ready;
    const waveExhausted = state.waveExhausted !== undefined ? Boolean(state.waveExhausted) : Boolean(prev.waveExhausted);
    const rawCdRatio = state.cooldownRatio !== undefined ? Number(state.cooldownRatio) : prev.cooldownRatio;
    const cooldownRatio = Number.isFinite(rawCdRatio) ? Math.max(0, Math.min(1, rawCdRatio)) : 0;
    const rawActRatio = state.activeRatio !== undefined ? Number(state.activeRatio) : prev.activeRatio;
    const activeRatio = Number.isFinite(rawActRatio) ? Math.max(0, Math.min(1, rawActRatio)) : 0;
    const rawCdSec = state.cooldownSec !== undefined ? Number(state.cooldownSec) : prev.cooldownSec;
    const cooldownSec = Number.isFinite(rawCdSec) ? Math.max(0, rawCdSec) : 0;
    const accentColor = Number.isFinite(state.accentColor) ? state.accentColor : prev.accentColor;
    const accentHex = typeof state.accentHex === 'string' && state.accentHex ? state.accentHex : prev.accentHex;

    const key = `${shortName}|${ready ? 1 : 0}|${waveExhausted ? 1 : 0}|${Math.round(cooldownRatio * 60)}|${Math.round(activeRatio * 60)}|${Math.ceil(cooldownSec)}|${accentColor}|${accentHex}`;
    if (key === this._abilityRenderKey) return;
    this._abilityRenderKey = key;

    this.abilityState = {
      shortName,
      ready,
      waveExhausted,
      cooldownRatio,
      activeRatio,
      cooldownSec,
      accentColor,
      accentHex
    };

    if (!this._destroyed && this.abilityBtn?.draw && this.abilityBtn?.container?.scene) {
      this.abilityBtn.draw(false);
    }
  }

  consumeAbility() {
    if (this.abilityQueued) {
      this.abilityQueued = false;
      return true;
    }
    return false;
  }

  destroy() {
    this._destroyed = true;
    this._clearTimers();
    this._btnPointerIds.clear();
    this.controller.resetAll();

    if (this.scene?.input) {
      this.scene.input.off('pointerdown', this._onPointerDown);
      this.scene.input.off('pointermove', this._onPointerMove);
      this.scene.input.off('pointerup', this._onPointerUp);
      this.scene.input.off('pointerupoutside', this._onPointerUp);
      this.scene.input.off('pointercancel', this._onPointerCancel);
      this.scene.input.off('gameout', this._onInterrupt);
    }

    if (typeof window !== 'undefined') {
      window.removeEventListener('blur', this._onInterrupt);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._onVisibilityChange);
    }

    if (this.root) {
      this.root.destroy(true);
    }
  }
}
