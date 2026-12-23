import { COLORS, FONTS } from '../config.js';
import { hasTexture, isCompactViewport, isTouchDevice } from './MenuUI.js';

/**
 * Responsive multi-touch Virtual Joystick (bottom-left) and
 * action buttons: FIRE, RELOAD, NEXT WEAPON (bottom-right).
 * Automatically displays on touch or compact viewports.
 */
export class VirtualJoystick {
  constructor(scene, opts = {}) {
    this.scene = scene;
    this.forceShow = Boolean(opts.forceShow);
    this.enabled = true;
    this.visible = false;

    this.moveVec = { x: 0, y: 0 };
    this.joyPointerId = null;
    this.firePointerId = null;
    this.firePressed = false;
    this.reloadQueued = false;
    this.switchQueued = false;
    this.isAutoMode = false;

    this.baseRadius = 56;
    this.thumbRadius = 24;
    this.maxDist = 42;
    this.joyOrigin = { x: 96, y: 500 };

    this.root = scene.add.container(0, 0);
    this.root.setScrollFactor(0);
    this.root.setDepth(210);

    // Joystick visuals
    this.joyContainer = scene.add.container(0, 0);
    this.baseGfx = scene.add.graphics();
    this.thumbGfx = scene.add.graphics();
    this.joyContainer.add([this.baseGfx, this.thumbGfx]);
    this.root.add(this.joyContainer);

    // Action buttons (bottom-right)
    this.fireBtn = this._makeActionButton('FIRE', 'icon_gun', 42, COLORS.blood, 0xff5252);
    this.reloadBtn = this._makeActionButton('RLD', 'icon_reload', 27, 0x2b323d, COLORS.amber);
    this.swapBtn = this._makeActionButton('SWAP', 'icon_restart', 27, 0x2b323d, COLORS.cyan);
    this.root.add([this.fireBtn.container, this.reloadBtn.container, this.swapBtn.container]);

    this._bindEvents();
    this.resize(scene.scale.width, scene.scale.height);
  }

  _makeActionButton(label, iconKey, radius, fillColor, borderColor) {
    const container = this.scene.add.container(0, 0);
    const gfx = this.scene.add.graphics();
    container.add(gfx);

    let iconObj = null;
    if (hasTexture(this.scene, iconKey)) {
      iconObj = this.scene.add.image(0, -6, iconKey);
      const scale = (radius * 0.78) / Math.max(iconObj.width, iconObj.height, 1);
      iconObj.setScale(scale);
      iconObj.setTint(COLORS.bone);
      container.add(iconObj);
    }

    const txt = this.scene.add.text(0, iconObj ? radius * 0.42 : 0, label, {
      fontFamily: FONTS.display,
      fontSize: `${radius >= 38 ? 13 : 10}px`,
      fontStyle: 'bold',
      color: COLORS.boneHex,
      letterSpacing: 1
    }).setOrigin(0.5);
    container.add(txt);

    const draw = (pressed = false, dimmed = false) => {
      gfx.clear();
      gfx.fillStyle(0x000000, 0.34);
      gfx.fillCircle(0, 2, radius + 2);
      gfx.fillStyle(fillColor, pressed ? 0.92 : dimmed ? 0.42 : 0.72);
      gfx.fillCircle(0, 0, radius);
      gfx.lineStyle(pressed ? 3 : 2, pressed ? 0xffffff : borderColor, dimmed ? 0.5 : 0.9);
      gfx.strokeCircle(0, 0, radius);
    };
    draw(false, false);

    return { container, gfx, iconObj, txt, radius, draw, pos: { x: 0, y: 0 } };
  }

  _drawJoystick(thumbDx = 0, thumbDy = 0, active = false) {
    this.baseGfx.clear();
    this.baseGfx.fillStyle(0x090b0f, active ? 0.52 : 0.36);
    this.baseGfx.fillCircle(0, 0, this.baseRadius);
    this.baseGfx.lineStyle(2, active ? COLORS.amber : COLORS.steel, active ? 0.85 : 0.5);
    this.baseGfx.strokeCircle(0, 0, this.baseRadius);
    this.baseGfx.lineStyle(1, 0xffffff, 0.14);
    this.baseGfx.strokeCircle(0, 0, this.baseRadius * 0.55);

    this.thumbGfx.clear();
    this.thumbGfx.fillStyle(active ? COLORS.amber : 0xced4da, active ? 0.88 : 0.55);
    this.thumbGfx.fillCircle(thumbDx, thumbDy, this.thumbRadius);
    this.thumbGfx.lineStyle(2, 0xffffff, active ? 0.9 : 0.45);
    this.thumbGfx.strokeCircle(thumbDx, thumbDy, this.thumbRadius);
  }

  _bindEvents() {
    this._onPointerDown = (pointer) => {
      if (!this.visible || !this.enabled) return;

      const px = pointer.x;
      const py = pointer.y;

      // Check action buttons first (with generous touch slop)
      if (this._hitBtn(this.fireBtn, px, py, 14)) {
        this.firePointerId = pointer.id;
        this.firePressed = true;
        this.fireBtn.draw(true, false);
        this.fireBtn.container.setScale(0.94);
        return;
      }

      if (this._hitBtn(this.reloadBtn, px, py, 12)) {
        this.reloadQueued = true;
        this.reloadBtn.draw(true, false);
        this.scene.time.delayedCall(120, () => {
          if (this.reloadBtn?.draw) this.reloadBtn.draw(false, false);
        });
        return;
      }

      if (this._hitBtn(this.swapBtn, px, py, 12)) {
        this.switchQueued = true;
        this.swapBtn.draw(true, false);
        this.scene.time.delayedCall(120, () => {
          if (this.swapBtn?.draw) this.swapBtn.draw(false, false);
        });
        return;
      }

      // Check joystick zone (bottom-left half of screen)
      const distJoy = Phaser.Math.Distance.Between(px, py, this.joyOrigin.x, this.joyOrigin.y);
      if (this.joyPointerId === null && (distJoy <= this.baseRadius * 1.9 || (px < this.scene.scale.width * 0.45 && py > this.scene.scale.height * 0.52))) {
        this.joyPointerId = pointer.id;
        this._updateJoyFromPointer(px, py);
      }
    };

    this._onPointerMove = (pointer) => {
      if (!this.visible || !this.enabled) return;
      if (pointer.id === this.joyPointerId) {
        this._updateJoyFromPointer(pointer.x, pointer.y);
      }
    };

    this._onPointerUp = (pointer) => {
      if (pointer.id === this.joyPointerId) {
        this.joyPointerId = null;
        this.moveVec.x = 0;
        this.moveVec.y = 0;
        this._drawJoystick(0, 0, false);
      }
      if (pointer.id === this.firePointerId) {
        this.firePointerId = null;
        this.firePressed = false;
        this.fireBtn.draw(false, this.isAutoMode);
        this.fireBtn.container.setScale(1);
      }
    };

    this.scene.input.on('pointerdown', this._onPointerDown);
    this.scene.input.on('pointermove', this._onPointerMove);
    this.scene.input.on('pointerup', this._onPointerUp);
    this.scene.input.on('pointerupoutside', this._onPointerUp);
  }

  _hitBtn(btn, px, py, slop = 10) {
    const d = Phaser.Math.Distance.Between(px, py, btn.pos.x, btn.pos.y);
    return d <= btn.radius + slop;
  }

  _updateJoyFromPointer(px, py) {
    const dx = px - this.joyOrigin.x;
    const dy = py - this.joyOrigin.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(this.maxDist, dist);
    const angle = Math.atan2(dy, dx);
    const tx = Math.cos(angle) * clamped;
    const ty = Math.sin(angle) * clamped;

    this.moveVec.x = dist > 6 ? tx / this.maxDist : 0;
    this.moveVec.y = dist > 6 ? ty / this.maxDist : 0;
    this._drawJoystick(tx, ty, true);
  }

  setFireButtonMode(isAuto) {
    this.isAutoMode = Boolean(isAuto);
    this.fireBtn.txt.setText(this.isAutoMode ? 'AUTO' : 'FIRE');
    this.fireBtn.draw(this.firePressed, this.isAutoMode);
  }

  setVisible(val) {
    this.visible = Boolean(val);
    this.root.setVisible(this.visible);
    if (!this.visible) {
      this.joyPointerId = null;
      this.firePointerId = null;
      this.firePressed = false;
      this.moveVec.x = 0;
      this.moveVec.y = 0;
    }
  }

  isShown() {
    return this.visible;
  }

  resize(layoutOrWidth, maybeHeight) {
    let width = this.scene.scale.width;
    let height = this.scene.scale.height;
    if (typeof layoutOrWidth === 'object' && layoutOrWidth !== null) {
      width = layoutOrWidth.width ?? width;
      height = layoutOrWidth.height ?? height;
    } else if (typeof layoutOrWidth === 'number') {
      width = layoutOrWidth;
      height = typeof maybeHeight === 'number' ? maybeHeight : height;
    }

    const shouldShow = this.forceShow || isTouchDevice(this.scene) || isCompactViewport(width, height);
    this.setVisible(shouldShow);

    const compact = width < 520;
    this.baseRadius = compact ? 50 : 58;
    this.thumbRadius = compact ? 22 : 25;
    this.maxDist = compact ? 38 : 44;

    const padX = compact ? 24 : 34;
    const padY = compact ? 28 : 34;

    this.joyOrigin = {
      x: padX + this.baseRadius,
      y: height - padY - this.baseRadius
    };
    this.joyContainer.setPosition(this.joyOrigin.x, this.joyOrigin.y);
    this._drawJoystick(0, 0, this.joyPointerId !== null);

    // Fire button bottom-right corner
    const fireX = width - padX - this.fireBtn.radius - 4;
    const fireY = height - padY - this.fireBtn.radius - 4;
    this.fireBtn.pos = { x: fireX, y: fireY };
    this.fireBtn.container.setPosition(fireX, fireY);

    // Reload button above-left of fire
    const rldX = fireX - (compact ? 66 : 76);
    const rldY = fireY + (compact ? 8 : 6);
    this.reloadBtn.pos = { x: rldX, y: rldY };
    this.reloadBtn.container.setPosition(rldX, rldY);

    // Swap weapon button above fire
    const swapX = fireX - (compact ? 14 : 18);
    const swapY = fireY - (compact ? 74 : 84);
    this.swapBtn.pos = { x: swapX, y: swapY };
    this.swapBtn.container.setPosition(swapX, swapY);
  }

  getMoveVector() {
    return { x: this.moveVec.x, y: this.moveVec.y };
  }

  isFirePressed() {
    return Boolean(this.firePressed);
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

  destroy() {
    if (this.scene?.input) {
      this.scene.input.off('pointerdown', this._onPointerDown);
      this.scene.input.off('pointermove', this._onPointerMove);
      this.scene.input.off('pointerup', this._onPointerUp);
      this.scene.input.off('pointerupoutside', this._onPointerUp);
    }
    this.root.destroy(true);
  }
}
